# Orari aggiornati dalla scheda Google

## Scopo
Mostrare sul sito chiusure e orari speciali inseriti nella scheda Google della Bottoneria, senza modificare il sito a mano.

## Come funziona
1. Ogni notte un **processo cron** di Aruba avvia `orari/aggiorna.php`.
2. Lo script chiede a Google gli orari dei prossimi 7 giorni e li salva in `orari/orari.json`.
3. All'apertura di una pagina, `main.js` legge quel file e lo confronta con gli orari normali.

| Situazione | Cosa si vede (piè di pagina e Contatti) |
|---|---|
| Chiusura oggi o nei prossimi 7 giorni | 10–18 (06-01 chiuso) |
| Orario diverso nei prossimi giorni | 10–18 (07-01 10–13) |
| Orario diverso oggi | 10–13 |

Il giorno corrente è in grassetto. Se Google non risponde, restano validi gli ultimi orari salvati; quando scadono (7 giorni) il sito mostra quelli normali.

## File sul server, cartella `orari/`

| File | A cosa serve |
|---|---|
| `config.php` | **L'unico da compilare** |
| `aggiorna.php` | Lo script, da non modificare |
| `orari.json`, `luogo.json` | Creati dallo script |

In `config.php` (modello: `config.esempio.php`):
- **`chiave`**: chiave di Google Cloud, limitata a *Places API (New)*; restrizioni delle applicazioni: *Nessuna*.
- **`segreto`**: parola segreta di almeno 16 caratteri, richiesta nell'indirizzo qui sotto.
- **`place_id`**: facoltativo; se vuoto, la scheda viene cercata in automatico.

`config.php` non va pubblicato su GitHub né cancellato dal server quando si ricarica il sito.

## Forzare l'aggiornamento
Aprire nel browser, con la parola segreta scritta in `config.php`:

    https://www.labottoneria.it/orari/aggiorna.php?segreto=PAROLA_SEGRETA

Deve comparire "Orari aggiornati" con l'elenco dei 7 giorni. Serve quando si cambia un orario che vale già per oggi.

**Cron**: stesso indirizzo, ogni giorno alle 23:05 UTC (00:05 in Italia, 01:05 con l'ora legale).

## Se qualcosa non va
- **Le note non compaiono**: controllare la data "aggiornato" in `https://www.labottoneria.it/orari/orari.json`. Se è vecchia, il cron non è partito.
- **"Google ha risposto 403"**: controllare le restrizioni della chiave e la fatturazione su Google Cloud.
- **"Google ha risposto 429"**: superato il limite giornaliero di richieste; riprovare il giorno dopo.
- **Cambiano gli orari normali**: vanno aggiornati anche in `src/contenuti.py`, rigenerando il sito; lo script gestisce solo le variazioni.
