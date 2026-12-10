<p align="center"><img src="docs/logo.png" width="160" alt="Omen"></p>

# Omen

**Vede chi c'è in casa, senza telecamere.**

Omen è una web app (installabile sul telefono) che mostra la casa in 3D, in vista "a muri abbassati", e accende le stanze dove i sensori Wi-Fi rilevano qualcuno. Dentro ogni stanza compaiono dei personaggi che si muovono quando c'è movimento e restano fermi quando la persona è ferma. In più tiene una cronologia di chi è entrato o uscito, dove e quando.

I dati arrivano da sensori **ESP32-S3** che leggono il Channel State Information (CSI) del Wi-Fi, elaborato dal sensing server open source [RuView](https://github.com/ruvnet/RuView). Nessuna telecamera, nessun microfono, nessun dispositivo da indossare.

| Giorno | Notte | Telefono |
|---|---|---|
| ![Giorno](docs/giorno.png) | ![Notte](docs/notte.png) | ![Telefono](docs/telefono.png) |

## Come funziona

```
ESP32-S3 (1 per stanza) --UDP CSI--> RuView sensing server --REST + token--> backend Omen --SSE--> browser / telefono
```

- **RuView** trasforma i dati CSI in presenza, livello di movimento e numero di persone per ogni sensore.
- **Backend Omen** (Python, FastAPI) interroga RuView ogni secondo con il token, che resta sul server e non arriva mai al browser. Traduce "sensore 1" in "Soggiorno", filtra i cambi di stato instabili, salva la cronologia e manda gli aggiornamenti in tempo reale al browser con Server-Sent Events.
- **Frontend** (Three.js, niente build step): casa low-poly generata da codice, muri che si abbassano dal lato della camera, luci per stanza, ciclo giorno/notte, personaggi animati, pannello stanze e timeline. Funziona come PWA dal collegamento sulla schermata Home.

## Allenamento personalizzato

RuView da solo distingue solo pochi stati fissi (vuoto, fermo, in movimento). Omen aggiunge un **allenamento tuo**, dalla scheda *Allena* dell'app:

1. scegli il sensore, la situazione (*Vuoto*, *Sul divano*, *In movimento*, *Solo il gatto*) e, quando serve, quante persone ci sono (1-4)
2. premi **Registra**: hai qualche secondo per metterti in posizione, poi Omen salva per 1-2 minuti i dati grezzi del sensore (ampiezza su ogni sottoportante Wi-Fi + le feature di RuView)
3. ripeti per ogni etichetta e premi **Addestra**

Omen taglia le registrazioni in finestre di 3 secondi, ne ricava ~80 numeri (forma media e variabilità del segnale, energia del movimento, respiro, RSSI) e allena un Random Forest per ogni sensore. La precisione mostrata è misurata sull'ultimo 30% di ogni registrazione, che il modello non ha visto. Da quel momento l'app usa il modello in tempo reale:

- *Sul divano* con N persone → N omini si siedono sul divano
- *In movimento* con N persone → N omini camminano per la stanza
- `gatto` (o `cane`) → compare il gatto
- `vuoto` → la stanza si spegne anche se RuView vede del "rumore"

I posti dove sedersi vengono dai mobili che metti nell'editor della casa.

## Modalità demo

Senza backend l'app parte da sola in **modalità demo**, con una famiglia simulata che si muove per casa. Si può forzare con `?demo=1`. Così la cartella `web/` può essere pubblicata anche come sito statico (c'è un workflow per GitHub Pages in `.github/workflows/pages.yml`).

## Avvio con Docker (sul server di casa)

Serve un sensing server RuView già funzionante.

```bash
git clone https://github.com/binodavinobogge/omen.git
cd omen
cp ~/ruview-token.txt ./ruview-token.txt   # token di RuView (non finisce su git)
docker compose up -d --build
```

Senza il plugin `docker compose`:

```bash
docker build -t omen .
docker run -d --name omen --restart unless-stopped --network host \
  -e RUVIEW_URL=http://127.0.0.1:3100 -e RUVIEW_TOKEN_FILE=/run/secrets/ruview_token \
  -v "$PWD/data:/data" -v "$PWD/ruview-token.txt:/run/secrets/ruview_token:ro" omen
```

Per aggiornare in un colpo solo: `./aggiorna.sh` (scarica, ricostruisce e riavvia).

Poi apri `http://<ip-del-server>:8088` dal telefono e aggiungilo alla schermata Home.

Variabili utili (in `docker-compose.yml` o in un file `.env`):

| Variabile | Default | Cosa fa |
|---|---|---|
| `RUVIEW_URL` | `http://127.0.0.1:3100` | indirizzo del sensing server (deve essere in `SENSING_ALLOWED_HOSTS` di RuView) |
| `HOLD_SECONDS` | `3` | secondi di stabilità prima che un cambio di stato diventi un evento |
| `POLL_INTERVAL` | `1.0` | ogni quanti secondi leggere RuView |
| `SAMPLE_HZ` | `10` | campioni grezzi al secondo letti per allenamento e previsione |
| `MIN_CONFIDENCE` | `0.55` | confidenza minima perché un'etichetta allenata venga mostrata |

## Personalizzare la casa

Dall'icona a matita in alto si apre l'**editor della casa**, una pianta 2D su una griglia in metri:

- **Stanza**: trascini un rettangolo sulla griglia. Le stanze vicine condividono il muro; i pallini verdi le ridimensionano.
- **Porta / Finestra**: clicchi su un muro, poi puoi trascinarle lungo il muro o cambiarne la larghezza.
- **Mobili**: divano, poltrona, letto, tavolo, cucina, vasca e altri. `R` ruota, `Canc` elimina, `Ctrl+Z` annulla.
- Per ogni stanza scegli nome, pavimento, colore della luce e **quale ESP32** c'è dentro.

Premi **Salva**: la pianta va in `data/layout.json` sul server e la vista 3D si ricostruisce da sola, con alberi e vialetto davanti alla porta d'ingresso. I posti dove gli omini si siedono o si sdraiano (divano, poltrona, letto, sedie, vasca) seguono i mobili che hai messo. In modalità demo la pianta resta salvata nel browser.

![Editor della casa](docs/editor.png)

La casa di esempio è in `DEFAULT_LAYOUT` dentro [`web/js/house.js`](web/js/house.js).

## Sviluppo senza hardware

```bash
pip install -r server/requirements.txt
python tools/fake_ruview.py &                                  # finto RuView su :3100
curl -X POST 'http://127.0.0.1:3100/scene?name=divano'         # cambia la scena simulata
RUVIEW_URL=http://127.0.0.1:3100 RUVIEW_TOKEN=test uvicorn server.main:app --port 8088
```

## API del backend

| Metodo | Percorso | Descrizione |
|---|---|---|
| GET | `/api/state` | stato attuale di stanze e sensori |
| GET | `/api/stream` | aggiornamenti in tempo reale (Server-Sent Events) |
| GET | `/api/events?limit=100` | cronologia ingressi/uscite |
| GET/PUT | `/api/mapping` | associazione sensore → stanza |
| GET/PUT/DELETE | `/api/layout` | pianta della casa (stanze, porte, finestre, mobili); DELETE torna alla casa di esempio |
| GET | `/api/train` | esempi registrati, risultati e previsione attuale |
| POST | `/api/train/record` · `/api/train/stop` | avvia (`{node_id, label, seconds}`) o ferma una registrazione |
| POST | `/api/train/fit` | addestra il modello di un sensore (`{node_id}`) |
| DELETE | `/api/train/label` · `/api/train/model` | elimina esempi di un'etichetta o il modello |
| GET | `/api/health` | controllo di salute |

## Limiti onesti

Il Wi-Fi sensing rileva *che* c'è qualcuno in una stanza e se si muove, non *dove* esattamente né *chi* è. Nell'app la posizione dei personaggi dentro la stanza è un'animazione, non una misura. Il conteggio delle persone di RuView è ancora sperimentale.

Pensata per uso personale in rete locale: non esporla su Internet senza aggiungere autenticazione.

## Licenze

Codice di Omen: MIT. Three.js è incluso in `web/js/vendor/` con la sua licenza MIT.
