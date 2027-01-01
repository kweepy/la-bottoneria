<?php
/*
 * Legge gli orari dei prossimi 7 giorni (giorni speciali compresi) dalla scheda
 * Google della Bottoneria e li salva in orari.json, che il sito legge all'apertura.
 *
 * Da avviare con un processo cron, in uno di questi modi:
 *   https://www.labottoneria.it/orari/aggiorna.php?segreto=PAROLA_SEGRETA
 *   php /percorso/del/sito/orari/aggiorna.php
 *
 * Se qualcosa va storto orari.json non viene toccato. Il sito usa il file solo se
 * contiene la data di oggi: altrimenti mostra gli orari normali.
 */

const FILE_ORARI = __DIR__ . '/orari.json';
const FILE_LUOGO = __DIR__ . '/luogo.json';
const RICERCA = 'La Bottoneria Merceria, Via Cremona 76, 25124 Brescia';

$daWeb = isset($_SERVER['REQUEST_METHOD']);
if ($daWeb) {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');
}

function errore($testo, $codice = 500)
{
    global $daWeb;
    if ($daWeb) {
        http_response_code($codice);
    }
    echo "ERRORE: $testo\n";
    exit(1);
}

function chiama($url, $campi, $config, $corpo = null)
{
    $c = curl_init($url);
    $intestazioni = ['X-Goog-Api-Key: ' . $config['chiave'], 'X-Goog-FieldMask: ' . $campi];
    if ($corpo !== null) {
        $intestazioni[] = 'Content-Type: application/json';
        curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($corpo));
    }
    curl_setopt_array($c, [
        CURLOPT_HTTPHEADER => $intestazioni,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 20,
    ]);
    $risposta = curl_exec($c);
    $stato = curl_getinfo($c, CURLINFO_HTTP_CODE);
    if ($risposta === false) {
        errore('Google non raggiungibile: ' . curl_error($c), 502);
    }
    $dati = json_decode($risposta, true);
    if ($stato !== 200 || !is_array($dati)) {
        $motivo = isset($dati['error']['message']) ? $dati['error']['message'] : 'risposta non valida';
        // Google allega il motivo preciso (es. SERVICE_DISABLED, BILLING_DISABLED, API_KEY_IP_ADDRESS_BLOCKED)
        foreach (isset($dati['error']['details']) ? $dati['error']['details'] : [] as $d) {
            if (isset($d['reason'])) {
                $motivo .= "\nMotivo: " . $d['reason'];
            }
            foreach (isset($d['metadata']) ? $d['metadata'] : [] as $nome => $valore) {
                $motivo .= "\n  $nome: $valore";
            }
        }
        errore("Google ha risposto $stato: $motivo", 502);
    }
    return $dati;
}

function salva($file, $dati)
{
    // scrive un file temporaneo e lo rinomina: il sito non legge mai un file a metà
    $tmp = $file . '.tmp';
    $testo = json_encode($dati, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (file_put_contents($tmp, $testo . "\n") === false || !rename($tmp, $file)) {
        errore('non riesco a scrivere ' . basename($file) . ' (permessi della cartella?)');
    }
}

/** Trova il Place ID della scheda, una volta sola, e lo ricorda in luogo.json. */
function placeId($config, $api)
{
    if (!empty($config['place_id'])) {
        return $config['place_id'];
    }
    $salvato = is_file(FILE_LUOGO) ? json_decode(file_get_contents(FILE_LUOGO), true) : null;
    if (!empty($salvato['id'])) {
        return $salvato['id'];
    }
    $dati = chiama("$api/v1/places:searchText", 'places.id,places.displayName,places.formattedAddress', $config,
        ['textQuery' => RICERCA, 'languageCode' => 'it', 'regionCode' => 'IT']);
    $trovati = [];
    foreach (isset($dati['places']) ? $dati['places'] : [] as $p) {
        $nome = isset($p['displayName']['text']) ? $p['displayName']['text'] : '';
        $via = isset($p['formattedAddress']) ? $p['formattedAddress'] : '';
        if (stripos($nome, 'bottoneria') !== false && preg_match('/cremona\D*76\b/i', $via)) {
            $trovati[] = $p['id'];
            echo "Scheda trovata: $nome, $via\n";
        }
    }
    if (count($trovati) !== 1) {
        errore('schede trovate: ' . count($trovati) . '. Scrivi il Place ID giusto in config.php.');
    }
    salva(FILE_LUOGO, ['id' => $trovati[0]]);
    return $trovati[0];
}

/** Minuti trascorsi dall'inizio del primo giorno, per un punto {date, hour, minute}. */
function minuti($punto, $inizio)
{
    if (!isset($punto['date']['year'], $punto['date']['month'], $punto['date']['day'])) {
        errore('orario di Google senza data');
    }
    $d = $punto['date'];
    // in UTC, così il cambio dell'ora legale non sposta i conti
    $giorno = gmmktime(0, 0, 0, $d['month'], $d['day'], $d['year']);
    $ore = isset($punto['hour']) ? $punto['hour'] : 0;
    $min = isset($punto['minute']) ? $punto['minute'] : 0;
    // "chiude alle 23:59" con truncated = fine della finestra di 7 giorni
    if (!empty($punto['truncated']) && $ore === 23 && $min === 59) {
        $min = 60;
    }
    return (int) (($giorno - $inizio) / 60) + $ore * 60 + $min;
}

/** Trasforma la risposta di Google in: data => lista di fasce "HH:MM-HH:MM". */
function giorni($luogo, $oggi)
{
    $inizio = gmmktime(0, 0, 0, $oggi[1], $oggi[2], $oggi[0]);
    $stato = isset($luogo['businessStatus']) ? $luogo['businessStatus'] : '';
    $aperture = [];
    if ($stato === 'CLOSED_PERMANENTLY') {
        errore('la scheda risulta chiusa definitivamente');
    }
    if ($stato !== 'CLOSED_TEMPORARILY') {
        if (!isset($luogo['currentOpeningHours'])) {
            errore('la scheda Google non riporta orari');
        }
        $periodi = isset($luogo['currentOpeningHours']['periods']) ? $luogo['currentOpeningHours']['periods'] : [];
        foreach ($periodi as $p) {
            if (!isset($p['close'])) {
                $aperture[] = [0, 7 * 1440]; // senza chiusura = sempre aperto
                continue;
            }
            $aperture[] = [minuti($p['open'], $inizio), minuti($p['close'], $inizio)];
        }
    }
    sort($aperture);
    $giorni = [];
    for ($g = 0; $g < 7; $g++) {
        $fasce = [];
        foreach ($aperture as $a) {
            $da = max($a[0], $g * 1440) - $g * 1440;
            $fino = min($a[1], ($g + 1) * 1440) - $g * 1440;
            if ($fino > $da) {
                $fasce[] = sprintf('%02d:%02d-%02d:%02d', intdiv($da, 60), $da % 60, intdiv($fino, 60), $fino % 60);
            }
        }
        $giorni[gmdate('Y-m-d', $inizio + $g * 86400)] = $fasce;
    }
    return $giorni;
}

// ------------------------------------------------------------------
if (!is_file(__DIR__ . '/config.php')) {
    errore('manca config.php: copia config.esempio.php e compilalo');
}
$config = require __DIR__ . '/config.php';
$segreto = isset($config['segreto']) ? (string) $config['segreto'] : '';
if ($daWeb) {
    if (strlen($segreto) < 16 || strpos($segreto, 'INCOLLA_QUI') === 0) {
        errore('in config.php manca una parola segreta di almeno 16 caratteri');
    }
    $ricevuto = isset($_GET['segreto']) && is_string($_GET['segreto']) ? $_GET['segreto'] : '';
    if (!hash_equals($segreto, $ricevuto)) {
        errore('accesso non consentito', 403);
    }
}
if (empty($config['chiave']) || strpos($config['chiave'], 'INCOLLA_QUI') === 0) {
    errore('in config.php manca la chiave di Google');
}
if (!function_exists('curl_init')) {
    errore("l'estensione cURL di PHP non è attiva");
}

$api = isset($config['api']) ? $config['api'] : 'https://places.googleapis.com'; // 'api' serve solo per le prove
$ora = new DateTime('now', new DateTimeZone('Europe/Rome'));
$id = placeId($config, $api);
$luogo = chiama("$api/v1/places/" . rawurlencode($id), 'businessStatus,currentOpeningHours', $config);
$giorni = giorni($luogo, explode('-', $ora->format('Y-n-j')));
salva(FILE_ORARI, ['aggiornato' => $ora->format('c'), 'giorni' => $giorni]);

echo "Orari aggiornati:\n";
foreach ($giorni as $data => $fasce) {
    echo "  $data  " . ($fasce ? implode(' e ', $fasce) : 'chiuso') . "\n";
}
