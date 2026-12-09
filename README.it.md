# 7th Sea Seconda Edizione per Foundry VTT (non ufficiale)

English: [README.md](README.md)

Un sistema di gioco per giocare a [7th Sea Seconda Edizione](https://www.chaosium.com/7th-sea/) su Foundry Virtual Tabletop: schede degli Eroi, tiri raggruppati in Incrementi, Ferite e Ferite Drammatiche, duelli, battaglie navali e il mazzo della Sorte. Segue il Manuale Base, e dove il manuale lascia una decisione al GM il sistema fa lo stesso.

![Scheda dell'Eroe, tema chiaro](tests/screenshots/character-sheet-light.png)

## Installazione

Serve **Foundry VTT v14**. In Foundry apri *Sistemi di gioco → Installa sistema* e incolla questo indirizzo del manifest:

```text
https://github.com/digennarot/svnsea2e/releases/latest/download/system.json
```

L'interfaccia è tradotta in italiano, inglese, tedesco, francese, spagnolo e portoghese brasiliano. I compendi (vantaggi, background, PNG) sono in italiano.

## Gli Eroi

Tratti e Abilità sono pallini sulla scheda. Punti Eroe, Ricchezza e Incrementi stanno nell'intestazione, ciascuno con i suoi pulsanti −/+. La traccia delle Ferite le mostra in ordine: ogni quinto cuore è una Ferita Drammatica, e con *Duro da Uccidere* se ne aggiunge una quinta. Gli effetti delle Ferite Drammatiche entrano nei tiri da soli. La prima dà un dado bonus, dalla seconda i Malvagi che prendono di mira l'Eroe tirano dadi in più, dalla terza i 10 esplodono, alla quarta l'Eroe è Inerme e il token lo segnala. Il pulsante accanto alla traccia, a fine scena, cancella le Ferite normali e lascia quelle Drammatiche.

La scheda segue il tema chiaro o scuro scelto nelle impostazioni di Foundry.

![Scheda dell'Eroe, tema scuro](tests/screenshots/character-sheet-dark.png)

### Creare un Eroe

In cima alla barra degli Attori, **Crea un Eroe** apre la creazione guidata, in nove passi: concetto, Nazione, Tratti, Background, Abilità, Vantaggi, Arcani, Storia e tocchi finali. La Nazione viene prima dei Tratti, così il suo bonus si vede subito; cambiarla toglie i Background che non le appartengono. Nel passo degli Arcani puoi pescare una carta dritta per la Virtù e una rovesciata per la Hubris, oppure sceglierle a mano. Questa pesca non tocca il mazzo della Sorte condiviso.

Su una scheda già avviata il pulsante **Suggerisci Valori** propone una build. Conserva la Nazione, i Background e i Vantaggi che ci sono e spende i punti rimasti; se mancano i Background chiede prima un archetipo fra Duellante, Cortigiano, Esploratore e Studioso. Un'anteprima mette a confronto i valori di adesso con quelli suggeriti, e nulla cambia finché non premi **Applica alla Scheda**, che sovrascrive Tratti e Abilità e aggiunge Background e Vantaggi senza toglierne nessuno. **Rigenera Variante** prova un'altra combinazione.

<p>
  <img src="tests/screenshots/suggest-build-preview.png" alt="Anteprima della build suggerita" width="360">
  <img src="tests/screenshots/suggest-build-applied.png" alt="La scheda dopo aver applicato il suggerimento" width="480">
</p>

### Background e Vantaggi

Trascinato su un Eroe, un Background alza di 1 le sue Abilità e aggiunge i suoi Vantaggi, cercati per nome prima fra gli Oggetti del mondo e poi nei compendi. Toglierlo annulla solo quello che aveva aggiunto: un Vantaggio che un altro Background dà ancora resta sulla scheda.

### Storie

Le Storie stanno nella scheda Destino. Scelta la ricompensa, il sistema conta gli Atti: il grado successivo per un Tratto o un'Abilità, il costo per un Vantaggio, 2 per la Stregoneria, da 1 a 5 per un obiettivo narrativo. Un Eroe ha una Storia attiva alla volta, due con *In Balia degli Eventi*. Quando la completi finisce nel Diario di Bordo e libera lo spazio. La ricompensa viene segnata come riscattata, ma sulla scheda la applichi tu.

## Tirare i dadi

Il tiro dalla scheda somma Tratto e Abilità, i dadi bonus, i Punti Eroe spesi e i dadi d'aiuto, che valgono 3 l'uno; ogni grado di Paura toglie un dado. Con un'Abilità da 3 in su, dopo il tiro puoi ritirare un dado. Il sistema propone poi i gruppi che danno più Incrementi e li puoi correggere prima di confermare: i dadi si separano con `+`, i gruppi con le virgole, come in `9 + 1, 8 + 2`. Con l'Abilità a 4 le somme di 15 valgono due Incrementi, a 5 i 10 esplodono.

Nella chat compaiono gli Incrementi, i gruppi e i dadi avanzati. Dalla carta del tiro:

- il pulsante **Aggiungi all'iniziativa** porta gli Incrementi dell'Eroe nel combattimento in corso;
- con **Infliggi Ferite** li spendi sul token preso di mira;
- con **Il GM compra i dadi inutilizzati**, che vede solo il GM, l'Eroe guadagna un Punto Eroe per dado avanzato e la riserva dei Punti Pericolo cresce di altrettanto;
- chi ha uno Stile di Duello trova anche le Manovre: Fendente, Parata, Finta, Affondo, Botta e Risposta. La stessa Manovra non si ripete due volte di fila nello stesso Round.

![Carta del tiro](tests/screenshots/chat-roll-card.png)

Se chiudi una finestra di scelta dopo il tiro, il tiro viene pubblicato con i gruppi proposti. I Punti Eroe si spendono al momento del tiro. Nei tiri coperti il giocatore decide prima di tirare se ritirare un dado, e i gruppi vengono scelti in automatico.

## Il combattimento

Un combattimento è una normale Sequenza d'Azione e l'iniziativa è il numero di Incrementi, mai un d20. In combattimento il primo tiro d'Approccio del Round imposta gli Incrementi da solo. A parità di Incrementi i Malvagi agiscono prima degli Eroi. Ogni nuovo Round li azzera, e così la fine dello scontro.

Durante lo scontro una barra in basso mostra a ogni giocatore i suoi combattenti e al GM chi sta agendo. Dalla barra si spende un Incremento o si infliggono Ferite; le stesse azioni sono nel menu contestuale del tracker.

Per infliggere Ferite prendi di mira un token, premi **Infliggi Ferite** e scegli quanti Incrementi spendere. Un'arma da fuoco aggiunge una Ferita Drammatica che non si può prevenire. Il proprietario del bersaglio trova **Subisci le Ferite** sulla carta e può prevenirle una per una con i propri Incrementi. Le Ferite le applica il client del GM, che quindi deve essere collegato. Le Squadre di Bruti non hanno Incrementi e infliggono tante Ferite quanta Forza resta loro.

## Le battaglie navali

Le battaglie navali usano le regole del capitolo 7 del Manuale Base, scritte dentro il sistema, senza motori di combattimento esterni.

![Scena di una battaglia navale](tests/screenshots/naval-combat-scene.png)

- Una battaglia è una normale Sequenza d'Azione. Gli Eroi tirano con i propri Tratti e le proprie Abilità e l'iniziativa conta gli Incrementi.
- La traccia della nave: 5 Colpi fanno un Colpo Critico (6 per una nave castigliana). Con 4 Colpi Critici, 5 con il Background *Battaglia Famosa*, la nave è Danneggiata: non spara e non previene i Colpi. Il Colpo successivo la affonda.
- L'Equipaggio è 10 (15 per una nave dell'Eisen) e si divide in Ciurme che agiscono come Squadre di Bruti a fine Round. Nel turno della nave la barra mostra un pulsante per ogni Ciurma che può ancora agire.

  ![I pulsanti delle Ciurme sulla barra del combattimento](tests/screenshots/naval-combat-hud.png)

- Una Ciurma tira tanti dadi quanta è la sua Forza e spende tutti gli Incrementi su un solo bersaglio: un Incremento è un Colpo sullo scafo o una Ferita a una Ciurma nemica, e ogni Ferita toglie un punto di Forza. Nella finestra dell'ordine c'è il +1 delle Avventure di combattimento, valido la prima volta nel Round.

  ![La bordata di una Ciurma in chat](tests/screenshots/naval-combat-chat.png)

- I Colpi su una nave si prevengono con gli Incrementi dell'Eroe del giocatore.

I ruoli a bordo (Capitano, Nostromo, Mastro Cannoniere…) sono narrativi, come il timone spezzato, l'albero abbattuto e la mitraglia: sono Conseguenze che racconta il GM. Origini, Background e Avventure sono bonus che il GM concede. Speronamento, tabelle dei danni critici, movimento e vento mancano perché il capitolo 7 non li prevede.

Il compendio *Guida al Combattimento & Battaglie Navali* riassume tutto questo in un diario.

## Il mazzo della Sorte

La Sorte è la magia del Fato delle Streghe di Vodacce. Il sistema ne contiene le 78 carte, 22 Arcani e quattro semi da 14 carte minori, come compendio di Carte di Foundry.

Nella barra delle Carte, **Lettura della Sorte** apre una lettura da 1, 3 o 5 carte. Il numero di posizioni è una regola della casa, perché il manuale non lo fissa. Dalla stessa finestra si pesca anche una carta sola in chat. Sulla carta in chat chi la possiede e il GM possono rivelarla, scartarla o passarla, e il GM può rimescolare gli scarti nel mazzo. **Interpreta** mostra il significato della carta, la Virtù se è dritta e la Hubris se è rovesciata, solo sullo schermo di chi lo preme. Un Arcano Maggiore rivelato si illumina e, se lo attivi nelle impostazioni, suona.

<p>
  <img src="tests/screenshots/sorte-back.png" alt="Una carta della Sorte coperta in chat" width="260">
  <img src="tests/screenshots/sorte-major-revealed.png" alt="Il Matto, rivelato" width="260">
</p>

Le azioni sul mazzo condiviso e sulle mani degli altri giocatori passano dal client del GM, che deve essere collegato.

## Le mappe

Nella barra delle Scene, **Importa Mappa** trasforma un'immagine in una scena con un ambiente predefinito, il credito dell'autore e la licenza. La Mappa di Théah non è inclusa: la Fan Material Policy di Chaosium non copre i tavoli virtuali. La scarichi dal sito di Chaosium e la converti con `tools/convert-map.py`, poi **Installa l'Atlante di Théah** aggiunge la scena con i segnaposti di capitali, città, porti e mari, collegati al diario *Atlante di Théah*. Fonti e licenze sono in [docs/map-sources.md](docs/map-sources.md).

![La finestra Importa Mappa](tests/screenshots/maps-theah-scene.png)

## I compendi

Vantaggi, Background, Arcani (Virtù e Hubris), Stregoneria, Stili di Duello, Società Segrete, Background e Avventure della nave, Qualità Mostruose, Squadre di Sgherri, i PNG e gli oggetti di *Eroi & Malvagi* e dei due volumi di *Nazioni di Théah*, il mazzo della Sorte, la guida al combattimento, l'Atlante di Théah e una macro che riallinea le note delle scene importate fino alla versione 5.8.1.

I compendi di *Eroi & Malvagi* e di *Nazioni di Théah* sono nascosti a tutti, GM compreso. Compaiono quando il GM attiva **Abilita compendi ufficiali** nelle impostazioni del sistema e conferma di possedere i manuali originali.

Il GM ha anche la finestra **Strumenti**, che si apre dalla barra degli Attori: ci trascini sopra gli attori e tieni d'occhio i loro Incrementi, Punti Eroe e Punti Pericolo. I Punti Pericolo stanno in un attore apposito, di tipo *Punti Pericolo*.

## Per chi scrive macro

Su un Eroe `system.wounds.value` conta solo le Ferite normali. Alzarlo da solo vale come Ferite subite, Drammatiche comprese. Per fissare entrambi i conteggi aggiorna insieme `system.wounds.value` e `system.dwounds.value`. Su una nave `wounds` sono i Colpi e `dwounds` i Colpi Critici.

## Contribuire

Il progetto usa Vite e Yarn.

1. `yarn install` installa le dipendenze.
2. `yarn build` compila il sistema nella cartella `dist`.
3. Copia `foundryconfig.json.example` in `foundryconfig.json` e imposta `dataPath` sulla cartella dati di Foundry, su Windows per esempio `C:\\Users\\Io\\AppData\\Local\\FoundryVTT`.
4. `yarn link-package` collega `dist` all'installazione di Foundry.
5. `yarn serve` avvia il server di sviluppo su `http://localhost:30001`, che inoltra la porta 30000 di Foundry e ricarica la pagina mentre modifichi.

Prima di una pull request lancia `yarn test` (Jest e i test degli strumenti), `yarn lint` e `yarn check:design`. L'ultimo controlla che gli stili usino solo i token `--ss-*` e che i colori abbiano contrasto sufficiente. Le regole di gioco vanno in funzioni pure, in `src/actor/rules.js` o nei moduli accanto, ognuna con il suo test.

### Test end-to-end

I test Playwright girano contro un Foundry acceso su `http://localhost:30000`, con il mondo `svnsea2e-test` già avviato.

1. Lancia `yarn build` e ricarica Foundry: il server serve `dist`, e con una build vecchia i test falliscono.
2. Imposta `FOUNDRY_PASSWORD` se il mondo ha una password e `FOUNDRY_URL` per un altro indirizzo.
3. Esci dall'account Gamemaster nel tuo browser. I test entrano come Gamemaster e Foundry respinge un utente già collegato.
4. `yarn test:e2e` lancia tutti i test, `yarn test:e2e tests/e2e/naval-combat.e2e.js --headed` solo la battaglia navale. `SLOWMO` (250 ms se non lo imposti) rallenta le azioni; con `SLOWMO=0` vanno alla massima velocità.

I test creano scene, attori e combattimenti e li cancellano alla fine. Le immagini di questo README vengono da questi test e stanno in `tests/screenshots/`.

### Ricostruire il mazzo della Sorte

Il mazzo si genera dal PDF del manuale in tre passaggi, ognuno sull'output del precedente.

1. `python tools/extract-sorte-cards.py "<PDF>" "<immagine del dorso>"` estrae le 78 carte e il dorso e scrive `src/card/sorte-manifest.json`. Si ferma se il PDF non contiene 22 Arcani e 4 × 14 carte minori. Richiede PyMuPDF.
2. `python tools/convert-sorte-webp.py` converte le immagini in WebP e aggiorna il manifest. Richiede Pillow.
3. `node tools/build-sorte-deck.mjs` scrive il compendio e allinea le chiavi `SORTE.*` in `public/lang/en.json` e `it.json`. Poi `yarn test` verifica il mazzo e le chiavi.

### Rilasci

Pubblicare una release su GitHub avvia il workflow di rilascio, che esegue i test, compila la versione del tag e carica `system.json` e `system.zip`. Se un'esecuzione fallisce o manca, si ripete da *Actions → Release Creation → Run workflow* indicando il tag esistente: i due file vengono sostituiti e le note di rilascio restano com'erano.

## Crediti

Nato dal [tutorial per i sistemi di FoundryVTT](https://gitlab.com/asacolips-projects/foundry-mods/foundryvtt-system-tutorial), con codice e idee dal sistema D&D 5e di Atropos. Autori: psychoph, mattraykowski, schmurtz, digennarot.

Questo sistema per Foundry VTT usa marchi e/o diritti d'autore di Chaosium Inc / Moon Design Publications LLC, secondo la Fan Material Policy di Chaosium Inc. Ci è espressamente vietato far pagare l'uso o l'accesso a questi contenuti. Il sistema non è pubblicato, approvato né autorizzato da Chaosium Inc. Per saperne di più sui prodotti di Chaosium Inc visita [www.chaosium.com](https://www.chaosium.com).
