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

Poi apri `http://<ip-del-server>:8088` dal telefono e aggiungilo alla schermata Home.

Variabili utili (in `docker-compose.yml` o in un file `.env`):

| Variabile | Default | Cosa fa |
|---|---|---|
| `RUVIEW_URL` | `http://192.168.1.254:3100` | indirizzo del sensing server (deve essere in `SENSING_ALLOWED_HOSTS` di RuView) |
| `HOLD_SECONDS` | `3` | secondi di stabilità prima che un cambio di stato diventi un evento |
| `POLL_INTERVAL` | `1.0` | ogni quanti secondi leggere RuView |

## Personalizzare la casa

- La pianta è in [`web/js/house.js`](web/js/house.js): stanze (rettangoli in metri), porte, finestre e arredi.
- Quale sensore sta in quale stanza si sceglie dall'app (icona ingranaggio), e viene salvato in `data/mapping.json`.

## Sviluppo senza hardware

```bash
pip install -r server/requirements.txt
python tools/fake_ruview.py &                                  # finto RuView su :3100
RUVIEW_URL=http://127.0.0.1:3100 RUVIEW_TOKEN=test uvicorn server.main:app --port 8088
```

## API del backend

| Metodo | Percorso | Descrizione |
|---|---|---|
| GET | `/api/state` | stato attuale di stanze e sensori |
| GET | `/api/stream` | aggiornamenti in tempo reale (Server-Sent Events) |
| GET | `/api/events?limit=100` | cronologia ingressi/uscite |
| GET/PUT | `/api/mapping` | associazione sensore → stanza |
| GET | `/api/health` | controllo di salute |

## Limiti onesti

Il Wi-Fi sensing rileva *che* c'è qualcuno in una stanza e se si muove, non *dove* esattamente né *chi* è. Nell'app la posizione dei personaggi dentro la stanza è un'animazione, non una misura. Il conteggio delle persone di RuView è ancora sperimentale.

Pensata per uso personale in rete locale: non esporla su Internet senza aggiungere autenticazione.

## Licenze

Codice di Omen: MIT. Three.js è incluso in `web/js/vendor/` con la sua licenza MIT.
