# Vietnam

Applicazione statica in italiano, Vite e TypeScript. Le due viste usano hash condivisibili e funzionano anche sotto un percorso di GitHub Pages. Il browser carica i moduli [Firebase Web SDK](https://firebase.google.com/docs/web/alt-setup) da gstatic, con versione fissata in `src/firebase.ts`. Serve una connessione anche per il primo accesso. Non c'è un server applicativo.

## Anteprima senza servizi

Dopo `npm ci`, avviare `npm run demo` e scegliere **Apri demo**. Solo in sviluppo, questo comando offre dati sintetici e una checklist in memoria. Per controllare le tappe reali in locale usare **Importa itinerario** dal controllo account. Il ricaricamento elimina tutte le modifiche della demo. La sincronizzazione e i permessi si provano con gli emulatori.

## Avvio e test locali

Usare Node 24 LTS con npm e, per l'integrazione, Java 21 e Firebase CLI. Se `firebase --version` funziona già, si può riutilizzare la CLI installata. Su Linux x64 il workflow scarica direttamente la [CLI standalone ufficiale](https://firebase.google.com/docs/cli#install_the_firebase_cli), evitando la risoluzione delle dipendenze npm della CLI. Per fare lo stesso in locale eseguire

```sh
mkdir -p "$HOME/.local/bin"
curl -fsSL --retry 3 https://firebase.tools/bin/linux/v15.38.1 -o "$HOME/.local/bin/firebase" &&
  chmod +x "$HOME/.local/bin/firebase"
export PATH="$HOME/.local/bin:$PATH"
firebase --version
```

Dalla radice del progetto eseguire

```sh
nvm use
npm ci
npm run typecheck
npm run build
npm test
npx playwright install --with-deps chromium
npm run test:rules
npm run test:ui
```

Le due ultime suite avviano e chiudono separatamente gli emulatori Auth e Firestore, su 127.0.0.1 porte 9099 e 8080, progetto isolato `demo-vietnam`. Chiudere prima eventuali emulatori avviati manualmente. Le prove del browser usano Chromium, il vero SDK e dati locali. Senza il file privato impiegano una fixture sintetica. Per il primo avvio servono i download della CLI, degli emulatori, del browser e dell'SDK.

Per provare l'app in locale eseguire `npm run emulators`. Vengono creati tre membri di prova, il primo amministratore, e un utente esterno per i test. Le credenziali temporanee dei membri appaiono nel terminale. In un secondo terminale eseguire `VITE_FIREBASE_EMULATORS=true npm run dev`. Usare lo stesso flusso di inizializzazione dell'amministratore descritto sotto. I dati degli emulatori sono temporanei. L'opzione emulatori è inattiva in produzione. Per la preview della build eseguire `npm run preview` dopo aver configurato e compilato il progetto. La preview usa la configurazione reale se presente.

## Firebase

1. Creare un progetto Spark, aggiungere una Web App e copiare i quattro valori della configurazione pubblica da Impostazioni progetto. Creare `.env.local` a partire da `.env.example`. Non inserire mai account di servizio, password o credenziali amministrative nelle variabili Vite.
2. In Authentication attivare [Email/Password](https://firebase.google.com/docs/auth/web/password-auth). Creare tre account dalla console come descritto sotto e annotare i rispettivi UID. Aggiungere il dominio Pages, ad esempio `utente.github.io`, e se necessario `localhost` ai domini autorizzati. L'app non offre registrazione. Anche un account Auth valido resta escluso senza documento membro.
3. Creare Cloud Firestore Standard in Native mode con database `(default)`, inizialmente chiuso. Dopo i test pubblicare il contenuto di `firestore.rules` dalla scheda Regole del progetto corretto. In alternativa usare la CLI con `firebase deploy --only firestore:rules --project ID_PROGETTO` dopo login e verifica del progetto. Il workflow Pages non pubblica le regole.
4. Dalla console creare il documento `trips/vietnam` e la sottocollezione `members`. Creare esattamente tre documenti con ID pari all'UID di Authentication. Ogni documento contiene `displayName` stringa breve, `order` intero distinto 0, 1 o 2, `role` stringa `admin` per una sola persona e `member` per le altre. Nessuna email nei documenti. Le modifiche ai membri si fanno dalla console. L'app attende conferma server prima di mostrare contenuti.
5. Con la configurazione reale eseguire `npm run dev`, accedere come amministratore e aprire il controllo account in alto a destra. Eseguire una volta **Inizializza checklist** con lista vuota. Il batch crea le sezioni e le voci di `src/seed.ts` con ID deterministici, senza stati. La presenza di una sola sezione o voce, anche archiviata, blocca l'inizializzazione. Modificare il file non aggiorna le checklist esistenti.
6. Sempre dal controllo account scegliere **Importa itinerario** e selezionare `itinerary.seed.json` dal disco privato. Verificare l'esito e le date. Il file viene letto in memoria dal browser. Solo i documenti validati vanno su Firestore. Il countdown del primo giorno viene calcolato nel browser e non crea documenti nelle note.

## Come entra ogni partecipante

1. Scegliere per ciascuna persona uno pseudonimo diverso, ad esempio `sole`, `luna` e `mare`. Usare lettere minuscole e numeri senza spazi.
2. In Firebase Console → Authentication → Users → Add user, inserire come email tecnica lo pseudonimo seguito da `@example.invalid`, ad esempio `sole@example.invalid`. Impostare una password lunga, casuale e diversa per ogni account. Non serve una casella email reale.
3. Copiare l’UID nel percorso membro indicato sopra e usare lo pseudonimo anche come `displayName`. Il ruolo dipende dal documento membro, mai dal nome utente.
4. Comunicare a ciascuno in privato il link, il solo pseudonimo e la rispettiva password. L’app aggiunge il suffisso tecnico prima dell’accesso. Sono accettati anche indirizzi completi per compatibilità con account esistenti.

Gli indirizzi tecnici non ricevono email di verifica o recupero. In caso di smarrimento l’organizzatore deve reimpostare la password mantenendo lo stesso UID, ad esempio con Firebase Admin SDK in un ambiente amministrativo esterno all’app. Non occorre raccogliere nomi reali, recapiti o numeri telefonici. Restano gli identificativi tecnici e i dati di utilizzo del servizio.

L’iniziale in alto apre il pannello account con Esci. La dicitura «Tu» identifica la colonna modificabile.

Tutti i membri possono rinominare le sezioni e le voci create da **Inizializza checklist**, anche nelle liste già esistenti. La modifica si sincronizza per tutti e conserva le scelte. Per le aggiunte manuali, anche dentro una sezione iniziale, la rinomina resta riservata al creatore e all’amministratore. Solo questi ultimi possono archiviare. Per attivare i nuovi permessi aggiornare le regole Firestore e l'app senza reinizializzare la checklist.

Assegnare `admin` soltanto all’UID dell’organizzatore. I due utenti `member` possono inserire singole voci e sezioni. Le regole riservano all’amministratore la creazione dei documenti con prefisso `base-` usati per inizializzare la checklist e le scritture dei luoghi e delle giornate. Nell’anteprima locale si usa sempre un amministratore fittizio.

## Importazione e manutenzione

Per ogni giornata, `label` indica le località e `activity` è il testo facoltativo sotto il titolo (massimo 48 caratteri). Le giornate senza attività restano compatibili. Per aggiungere le attività a un viaggio esistente, pubblicare le regole Firestore aggiornate, aggiornare l'app su Pages e reimportare il JSON privato da **Account → Importa itinerario**. Non serve svuotare il database.

Il file è un oggetto con `places` (ID → oggetto) e `days` (18 giorni in ordine consecutivo). Lo schema esatto è in `src/model.ts`. Usare ID stabili minuscoli, coordinate decimali lon/lat verificate e `colorKey` in formato #RRGGBB. Massimo 20 luoghi, quattro riferimenti e quattro tratte per giornata. `external-west` rappresenta solo il bordo sinistro per i voli. Per ogni notte mantenere lo stesso `journey`, mezzo ed estremi nelle fasi `depart`, eventuale `transit` e `arrive`. Una destinazione futura non indica una visita. Se manca un punto, ometterlo nella tratta, usare `confirmed: false`, aggiungere una breve `label` e indicare l'incertezza. Il mezzo sconosciuto ha valore `unknown`.

Per aggiornare una tappa modificare la copia privata, verificare eventuali giornate collegate ed eseguire `npm test`. Reimportare il file completo. Prima di scrivere, l'app avvia il download di un backup JSON dei luoghi e delle giornate esistenti. Conservare il backup fuori dalla cartella pubblica. L'importazione usa un batch atomico e non tocca note, stati o checklist. I luoghi rimossi dal file restano nel database senza comparire se non referenziati. In caso di errore controllare il JSON, le regole e i [limiti di accesso nei batch](https://firebase.google.com/docs/firestore/security/rules-conditions). Non eseguire importazioni concorrenti. Il backup dell'itinerario non comprende le altre raccolte.

Le sottocollezioni sono `members`, `places`, `days`, `sections`, `items`, `statuses` e `notes`. Si usano listener in memoria con filtro locale delle note, senza indici compositi. Il caricamento include i documenti archiviati. Controllare periodicamente le quote Spark. I tre valori delle scelte sono `yes`, `no` e `maybe`. «In valigia» salva `yes` con `packed: true` in tutte le sezioni. Ritornare a «Porto/Fatto» rimuove il flag. «Rimuovi scelta» elimina solo lo stato personale. Due contatori separano le scelte decise della sezione «Importanti» da quelle di tutte le altre sezioni («Bagaglio»). La legenda e i filtri sono comuni. Gli indirizzi HTTP, HTTPS e www. in note, voci e titoli di sezione si aprono in una nuova scheda. Le liste già inizializzate conservano le proprie sezioni e scelte. Per usare «In valigia» anche nella vecchia sezione di prepartenza occorre pubblicare le regole aggiornate.

Per recuperare una sezione, una voce o una nota aprire il documento nella console e riportare `archived` a booleano falso. Ripristinare anche l'eventuale sezione madre. Le scelte restano associate agli ID originari. Per revocare un accesso rimuovere il documento membro e disabilitare l'account Auth. Attendere la conferma delle scritture prima di chiudere la pagina. Le bozze durano solo nella sessione della pagina.

## Pacchetto statico precompilato

Se si riceve lo ZIP statico senza configurazione Firebase, estrarlo e compilare i quattro campi pubblici di `firebase-config.json` accanto a `index.html`. Servire la cartella tramite HTTP o HTTPS. Non inserire segreti né il seed nella cartella. Un progetto compilato con le quattro variabili Vite usa direttamente quei valori. Se le variabili sono parziali, la configurazione viene rifiutata per evitare di mescolare progetti. Per GitHub Actions usare le variabili indicate sotto.

## Prova manuale prima della pubblicazione

1. Per provare l’interfaccia senza Firebase usare `npm run demo`. Importare il file privato dal pannello account. La demo riparte con dati sintetici a ogni refresh.
2. Verificare su telefono il primo e l’ultimo giorno, la centratura del selettore, un trasferimento notturno nelle due date e il ritorno alla stessa data dopo un cambio pagina. La linea del treno notturno collega gli stessi estremi nei due giorni e le fasi distinguono partenza e arrivo. Il tratto puntinato segnala un collegamento ipotizzato. Senza uno degli estremi il mezzo compare solo nella legenda.
3. Scorrere orizzontalmente con un dito dal centro della mappa verso sinistra. In Checklist scorrere ancora verso sinistra per verificare il rimbalzo e verso destra per tornare. Provare lo scroll verticale, il bordo del dispositivo, il selettore, i moduli e la preferenza di movimento ridotto. Nessuna scelta deve cambiare durante il gesto.
4. Per il test con due identità usare prima gli emulatori in due profili indipendenti. Aggiungere note simultanee e controllare il giorno associato. Verificare che un partecipante possa modificare solo le proprie scelte, non veda le azioni amministrative e mantenga una bozza quando l’altro utente cambia una cella. Controllare anche Esci e la persistenza dopo un refresh.
5. Con la configurazione reale di Firebase in `.env.local` eseguire `npm run build && npm test && npm run preview`. Aprire il link del terminale. Le scritture effettuate qui sono reali. Per provare da telefono usare l’indirizzo HTTPS di Pages dopo il deploy. Non aprire `index.html` con un doppio clic.

## Primo push su GitHub

Creare un repository vuoto, senza README iniziale. Per il primo push usare una cartella nuova in cui estrarre solo lo ZIP dei sorgenti, compresi i file nascosti. Verificare che ci siano `.github/workflows/deploy.yml` e `.gitignore`. Tenere il JSON dell’itinerario altrove. Con Git già autenticato, dalla radice estratta eseguire

```sh
git init -b main
git add .github .gitignore .env.example .nvmrc README.md firebase.json firestore.rules index.html package.json package-lock.json public src tests tsconfig.json vite.config.ts
git diff --cached --name-only
git diff --cached
```

Dopo il controllo dei file, sostituire UTENTE e REPO con i nomi corretti ed eseguire

```sh
git commit -m "Prima versione di Vietnam"
git remote add origin https://github.com/UTENTE/REPO.git
git push -u origin main
```

Se il repository esiste già con una cronologia, clonarlo e copiare i sorgenti nel clone. In questo caso saltare `git init` e `git remote add`. Non forzare il push. Il push da solo non avvia il deploy. Da Actions eseguire prima il workflow senza la spunta di pubblicazione per verificare gli emulatori e Chromium, poi configurare le variabili e rilanciarlo con la spunta.

## GitHub Pages e riservatezza

- Tenere fuori da Git i documenti locali di progetto, PDF, seed, backup, dati personali, file di ambiente e schermate reali. Controllare `git status --ignored` e `git diff --cached` prima di ogni commit. Se file privati fossero già tracciati, il solo gitignore sarebbe insufficiente. Non servire la radice del repository con un server statico generico.
- In Settings → Pages scegliere **GitHub Actions**. In Settings → Secrets and variables → Actions → Variables impostare `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
- Il workflow verifica le pull request e si può avviare manualmente. La pubblicazione richiede il branch `main` e la spunta **Pubblica su GitHub Pages dopo i test**. Viene inviato solo `dist/` con base relativa. Verificare da browser privato che l'accesso preceda qualunque contenuto. Le regole Firestore sono indispensabili anche se il client è pubblico.

## Geografia

Il file `src/assets/vietnam.geojson` contiene la sola geometria MultiPolygon del paese VNM estratta da [Natural Earth Admin 0 Countries 1:50m](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson), [pubblico dominio](https://www.naturalearthdata.com/about/terms-of-use/). Sono conservati tutti gli otto poligoni della fonte. La proiezione cilindrica equidistante ha parallelo standard 16° N e scala uniforme. Le coordinate del seed privato sono riferimenti geografici da [GeoNames](https://www.geonames.org/) (CC BY 4.0) e [Mapcarta](https://mapcarta.com/) con dati [OpenStreetMap](https://www.openstreetmap.org/copyright). Le linee sono schemi tra punti, senza GPS, geocoding live o indicazioni stradali. I riferimenti regionali non individuano pernottamenti.

## Apertura dalla schermata Home

Al primo accesso autorizzato per utente e browser appare la guida allo swipe e all’installazione. Si può riaprire dal pannello account con **Guida e installazione**. Il browser conserva localmente solo la preferenza di visualizzazione della guida per questo scopo. Toccare **Aggiungi** per aprire la conferma nativa se disponibile o visualizzare i passaggi manuali. La X chiude la guida senza installare nulla. In modalità autonoma la guida mostra solo lo swipe.

Dopo la pubblicazione via HTTPS aprire il sito su telefono. Su iPhone usare Safari → Condividi → Aggiungi alla schermata Home e attivare «Apri come app web» se disponibile. Su Android usare Chrome → menu ⋮ → Installa e crea scorciatoia → Installa. Le diciture dipendono dalla versione del browser.

Avviare Vietnam dall’icona sulla Home per usare la finestra autonoma. Un normale link può continuare ad aprirsi nel browser. Il manifest mantiene avvio e ambito nella stessa sottocartella di GitHub Pages. L’accesso e la sincronizzazione richiedono ancora la connessione. Se era già presente una scorciatoia con la vecchia icona, rimuoverla e aggiungerla nuovamente dopo il deploy.
