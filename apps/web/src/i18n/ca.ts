import type { en } from './en';

export const ca: typeof en = {
  appTitle: 'Ultimate Scorekeeper',

  templateSelectLabel: 'Plantilla',
  templatePredefinedGroup: 'Predefinides',
  templateCustomGroup: 'Les teves plantilles',
  templateGrassName: 'Gespa',
  templateBeachName: 'Platja',
  saveAsTemplateBtn: 'Desar plantilla',
  saveTemplateTitle: 'Desar plantilla',
  saveTemplateHint:
    "Desa aquestes regles i els ajustos d'estadístiques per reutilitzar-los — no els equips, el resultat del llançament de moneda, els jugadors ni quin equip se segueix.",
  saveTemplateNamePlaceholder: "p. ex. Lliga d'estiu",
  saveTemplateNameLabel: 'Nom de la plantilla',
  saveTemplateModeNew: 'Nova plantilla',
  saveTemplateModeUpdate: 'Actualitzar existent',
  saveTemplateReplaces: 'Ja existeix una plantilla anomenada "{name}" — en desar es reemplaçarà.',
  saveTemplateUpdateBtn: 'Actualitzar',
  saveTemplateReplaceBtn: 'Reemplaçar',
  btnDeleteTemplate: 'Eliminar plantilla',
  confirmDeleteTemplateTitle: 'Eliminar plantilla desada?',
  confirmDeleteTemplate: 'Eliminar "{name}"? Aquesta acció no es pot desfer.',
  fieldTime: 'Temps',
  fieldBreak: 'Descans',
  fieldDuration: 'Durada',
  unitMin: 'min',
  unitSec: 's',
  stepDown: 'Reduir {label}',
  stepUp: 'Augmentar {label}',
  endCapNoneShort: 'Sense CAP',
  endCapCondShort: 'Condicional',
  matchTitle: 'Partit',
  startFix: 'Revisa {section} per començar',
  sumPoints: '{n} pts',
  sumCapNone: 'sense CAP',
  sumCapCond: 'CAP +{n} si dif. >{x}',
  sumAt: 'a {n}',
  sumBreak: 'descans {d}',
  sumNoBreak: 'sense descans',
  sumOff: 'Desactivat',
  sumNoLimit: 'Sense límit',
  sumAutoOff: 'Automàtiques desactivades',
  setupTitle: 'Configuració del partit',
  division: 'Divisió',
  divisionOpen: 'Open',
  divisionWomen: 'Femení',
  divisionMixed: 'Mixta',
  fieldNumber: 'Camp',
  teamA: 'Equip 1',
  teamB: 'Equip 2',
  teamName: "Nom de l'equip",
  teamColor: 'Color',
  addAsNewTeam: 'Afegir "{name}" com a nou equip',
  deleteTeamAria: "Eliminar l'equip desat {name}",
  clearTeamNameAria: 'Esborrar {name}',
  confirmDeleteTeamTitle: 'Eliminar equip desat?',
  confirmDeleteTeam:
    'Eliminar "{name}" i la seva plantilla desada d\'aquest dispositiu? Aquesta acció no es pot desfer.',
  btnDeleteTeam: 'Eliminar equip',
  genderRatioTitle: 'Ràtio de gènere',
  ratioAbbaLabel: 'Anunciar la ràtio de gènere (ABBA)',
  ratioAbbaOnHint:
    "L'aplicació anuncia la ràtio de cada punt, alternant cada dos punts, i la mostra a la pantalla del partit.",
  ratioAbbaOffHint: "Els equips acorden la ràtio a cada punt; l'aplicació no l'anuncia.",
  coinToss: 'Resultat del sorteig',
  coinTossHelp: 'Llanceu un disc amb els capitans i anoteu el resultat:',
  startingOffense: 'Equip que rep el primer pull (atac)',
  startingSide: "Equip que comença a l'esquerra",
  startingRatio: 'Ràtio de gènere inicial',
  ratioMale: 'Nois',
  ratioFemale: 'Noies',
  ratioPosition1: 'Primer de {genderLower}',
  ratioPosition2: 'Segon de {genderLower}',
  startingTimeEnabled: "El partit té una hora d'inici programada",
  startingTimeLabel: "Hora d'inici",
  startingTimeInPast: "L'hora d'inici ha de ser posterior a l'hora actual",
  startsIn: 'Comença en {d}',
  winConditions: 'Condicions de victòria',
  winConditionsEnabled: 'Jugar amb límit de punts o temps',
  targetScore: 'Puntuació',
  halfScore: 'Puntuació',
  timeLimit: 'Temps (minuts)',
  halfTimeLimit: 'TEMPS (Minuts)',
  endCapLabel: 'CAP',
  endCapNone: 'Sense CAP — acabar el punt actual',
  endCapPlus: 'CAP +{n}',
  endCapCond: 'CAP +{n} condicional (només si la diferència després del punt actual és > {x})',
  capDiff: 'Diferència requerida',
  halfTimeTitle: 'Half',
  halfTimeEnabled: 'Jugar amb descans',
  halfCapPlus: 'CAP +1',
  timeoutsTitle: 'Temps morts',
  timeoutsEnabled: 'Permetre temps morts',
  timeoutsCount: 'Per equip',
  timeoutsScope: 'Assignació',
  timeoutsScopeHalf: 'Per part',
  timeoutsScopeGame: 'Per partit',
  timeoutLastFive: 'Permetre temps morts en els últims 5 minuts del partit',
  setupNoTimeoutsLastFive: 'No hi ha temps morts en els últims 5 minuts del partit.',
  waterBreakTitle: "Pauses d'hidratació",
  waterBreakHelp:
    "Pauses d'hidratació per calor (Apèndix B4.3 de la WFDF): parades addicionals entre punts que decideixen els oficials del torneig. Mai no consumeixen els temps morts de cap equip. També en pots demanar una a mà durant el partit, amb el botó de la mà alçada.",
  waterBreakEnabled: 'Demanar les pauses automàticament',
  waterBreakScores: 'Quan el primer equip arribi a',
  startGame: 'Començar partit',
  teamsRequired: 'Posa nom als dos equips per començar',
  duplicateTeamNames: 'Els noms dels equips han de ser diferents',
  halfScoreInvalid: 'El marcador de descans ha de ser menor que el marcador objectiu',
  language: 'Idioma',
  pastGamesTitle: 'Historial de partits',
  pastGamesEmpty:
    'Encara no hi ha partits desats. Un partit es desa aquí quan acaba: en anotar-se el seu últim punt o en acabar-lo des del menú.',
  pastGameUnfinished: 'Sense acabar',
  pastGameTournament: 'Torneig',
  pastGameShared: 'Compartit',
  pastGameWaiting: "Pendent d'enviar",
  pastGameNotSent: 'No enviat',
  deleteGameAria: 'Eliminar {match} dels partits anteriors',
  confirmDeleteGameTitle: 'Eliminar aquest partit?',
  confirmDeleteGame: 'Eliminar "{match}" d\'aquest dispositiu? Aquesta acció no es pot desfer.',
  confirmDeleteGameTournament: "Només s'esborra d'aquest mòbil, no del torneig.",
  confirmDeleteGameWaiting: "El que està pendent d'enviar es conserva per enviar-lo.",
  confirmDeleteGameNotSent:
    'Una part no s’ha enviat mai: copia-la abans si l’organització la necessita.',
  btnDeleteGame: 'Eliminar partit',
  keptGameContinue: 'Continuar',
  keptGameDelete: 'Eliminar',
  btnBack: 'Tornar',
  aboutBtn: "Sobre l'app",
  aboutTitle: "Sobre l'app",
  aboutStoryBold: 'Ultimate Scorekeeper',
  aboutStory: " està dissenyada per a anotadors que no necessàriament coneixen l'esport.",
  aboutStory2:
    " Una barra d'assistència permanent indica a l'anotador exactament què dir i quin senyal de mà fer servir en cada moment del partit, de manera que no cal experiència prèvia en Ultimate per portar un partit.",
  aboutCreditsLabel: 'Crèdits',
  aboutDesignedByPrefix: 'Dissenyada, desenvolupada i mantinguda per Xavi #29 de ',
  aboutDesignedBySuffix: '.',
  aboutBasedOnPrefix: 'Basada en una aplicació Android, ',
  aboutBasedOnMiddle: ', de Kýkhë #00 ',
  aboutBasedOnSuffix: '.',
  aboutQuestion: 'Alguna pregunta o suggeriment? Obre un issue a GitHub:',
  aboutVersion: 'Versió {version}',

  installBannerTitle: 'Instal·la Scorekeeper',
  installBannerBody:
    "Afegeix-la a la pantalla d'inici per accedir-hi amb un toc i veure-la a pantalla completa.",
  installBannerIosBody: 'Toca la icona de compartir i després "Afegir a pantalla d\'inici".',
  installBannerOpenTitle: 'Scorekeeper ja està instal·lada',
  installBannerOpenBody: "Obre-la des de la pantalla d'inici per a la millor experiència.",
  btnInstall: 'Instal·lar',
  dismissBanner: 'Descartar',

  statsTitle: 'Estadístiques',
  statsEnabled: 'Registrar estadístiques',
  statsModeLabel: 'Registrar',
  statsModeTeams: 'Equip',
  statsModeTeamsHint:
    'Afegeix la pregunta "quin equip?" a cada falta, travelling i aturada. No cal roster, i mai s\'anomena ningú.',
  statsModePlayers: 'Jugador',
  statsModePlayersHint:
    'Els gols, assistències, pèrdues i lesions poden anomenar un jugador del roster. El roster de cada equip és a Equips, a dalt.',
  trackedTeamLabel: 'Jugadors de',
  trackedTeamBoth: 'Els dos equips',
  trackTurnoversLabel: 'Pèrdues',
  trackTurnoversHint:
    "Afegeix el botó Turn a la pantalla de joc, i amb ell la barra de possessió, les estadístiques en directe i les xifres de pèrdues de l'informe.",
  trackGoalPlayersLabel: 'Preguntar qui ha marcat',
  trackGoalPlayersHint:
    "Desactivat, un gol és només un gol. Activat, pregunta per l'anotador i l'assistència — sempre pots omplir-los després des del registre.",
  trackTurnoverPlayersLabel: 'Preguntar qui ha perdut el disc',
  trackTurnoverPlayersHint:
    "Desactivat, Turn només registra la pèrdua. Activat, pregunta qui ha perdut el disc i qui l'ha forçat — més detall, però molts tocs en un punt ràpid.",
  trackPassesLabel: 'Passades',
  trackPassesHint:
    "Afegeix un botó Pass al costat de Turn: un toc per passada completada, mantén premut per desfer l'última. Mai pregunta qui l'ha llançat. Si se segueix un sol equip, les passades de l'altre són opcionals: l'informe només les mostra quan en registres alguna.",

  // Seguiment de línies. Només en mode Estadístiques d'equip, on se segueix un sol
  // roster (vegeu lineTrackingEnabled). MMP/FMP són els termes de la WFDF i es
  // queden en anglès a tots els diccionaris, com les etiquetes lbl*.
  linesTitle: 'Línies',
  linesEnabledLabel: 'Registrar qui juga cada punt',
  linesEnabledHint:
    "Registra la línia que salta al camp a cada punt, perquè l'informe pugui dir qui ha jugat més i com han anat els seus punts. Desactivat, res no canvia.",
  lineSizeLabel: 'Jugadors al camp',
  lineGenderCheckLabel: 'Comprovar la proporció de gènere',
  lineGenderCheckNone: 'No comprovar',
  lineGenderCheckNoneHint:
    'Les línies es registren sense mirar la proporció. Tria això quan el partit porta una proporció que no sempre pots complir.',
  lineGenderCheckRatio: 'Seguir la proporció del partit',
  lineGenderCheckRatioHint:
    'La proporció esperada de cada línia segueix la del partit — {female} FMP i {male} MMP amb {size}, alternant amb la proporció.',
  lineGenderCheckFixed: 'Proporció fixa',
  lineGenderCheckFixedHint: 'La mateixa proporció cada punt, digui el que digui la del partit.',
  lineFixedFemaleLabel: 'FMP al camp',
  lineFixedSplit: '{female} FMP / {male} MMP',
  lineSavedTitle: 'Línies predefinides',
  lineOnlyOnField: 'Només es llisten els jugadors registrats en aquest punt.',
  lineOnlyOnFieldGoal: 'Només es llisten els jugadors registrats en aquell punt.',
  injurySubTitle: 'Qui entra?',
  injurySubChangeTitle: 'Qui canvia?',
  injurySubHint: 'Surt {players}. Tria qui el substitueix, o omet-ho si no entra ningú.',
  injurySubNoBench: 'Tot el roster ja és al camp.',
  injurySubNoMatch:
    'No hi ha ningú fora del camp amb la mateixa marca MMP/FMP, i un canvi ha de mantenir la proporció de la línia.',
  injurySubStaysOn: 'No hi ha qui entri per {players}, així que continua jugant.',
  btnOk: "D'acord",
  injurySubOtherHint:
    "L'altre equip té una lesió, així que pots canviar {count} jugador. Tria qui surt i qui entra, o omet.",
  injurySubNoChange: 'Ara mateix no es pot fer cap canvi.',
  injurySubOffLabel: 'Surten',
  injurySubOnLabel: 'Entren',
  injurySubCount: '{off} surten · {on} entren',
  injurySubSplit: '(surten {offFmp} FMP / {offMmp} MMP · entren {onFmp} FMP / {onMmp} MMP)',
  injurySubIssueCount: 'Un canvi és un per un: així la línia queda amb un nombre diferent.',
  injurySubIssueAllowance: 'Aquesta lesió permet {count} canvi.',
  injurySubIssueRatio: 'Les marques que entren no coincideixen amb les que surten.',
  injurySubSkip: 'Sense canvi',
  lineAddTitle: 'Nova línia',
  lineEditTitle: 'Editar línia',
  lineAddBtn: 'Afegir una línia',
  lineEditSaved: 'Editar {name}',
  lineNameTaken: 'Ja hi ha una línia amb aquest nom.',
  lineMissingPlayers: '{count} ja no són al roster',
  lineSavedEmptySetup:
    'Cap encara. Posa nom a les línies que juga aquest equip i seran a un toc durant el partit, i aquí un altre cop la propera vegada.',
  lineSavedForTeam: 'Desades amb {team}',
  genderMmp: 'MMP',
  genderUnmarked: 'Sense marca',
  genderFmp: 'FMP',
  genderUnset: 'Sense definir',
  genderToggle: '{name} — gènere: {value}',

  lineDialogTitle: 'Línia — {team}',
  lineColPoints: 'Pts',
  lineColPointsFull: 'Punts jugats',
  lineColLast: 'Últ.',
  lineColLastFull:
    'Els últims 6 punts: una barra és un punt jugat (més alta, més llarg), un punt és un punt a la banqueta',
  lineColHold: 'Hold',
  lineColHoldFull: "Punts d'atac guanyats, sobre punts d'atac jugats",
  lineColBreak: 'Brk',
  lineColBreakFull: 'Breaks marcats, sobre punts de defensa jugats',
  lineColTurns: 'TO',
  lineColTurnsFull: "Pèrdues d'aquest jugador",
  lineColDefenses: 'D',
  lineColDefensesFull: 'Pèrdues que ha forçat aquest jugador',
  lineSortRest: 'Descans',
  playerSortRest: 'més descansats primer',
  lineSavedRecord: '{won} de {played} punts guanyats',
  lineModeCurrent: 'Aquest punt',
  lineModeNext: 'Pròxim punt',
  lineCountOf: '{count} de {size}',
  lineCountPlain: '{count} a la línia',
  lineUnmarked: '{count} sense definir',
  lineIssueSize: 'Són {count} al camp, no {size}.',
  lineIssueRatio: 'Això trenca la proporció que demana aquest punt ({female} FMP / {male} MMP).',
  lineNoRoster: "Afegeix jugadors al roster primer — la línia es tria d'aquí.",
  linePromptBtn: 'Registrar línia',
  lineNextPending: 'Pròxim punt: {count} registrats',
  btnLineSaveAnyway: 'Desar igualment',
  btnLineConfirmAnyway: 'Toca un altre cop per desar',
  btnSaveLine: 'Desar aquesta línia',
  lineSaveNamePrompt: 'Nom de la línia',
  lineSaveNamePlaceholder: 'O1, D1, Zona…',
  lineSavedConfirm: 'Desada com a {name}',
  lineDeleteSaved: 'Eliminar {name}',
  lineLoadSaved: 'Carregar {name}',

  playersTitle: 'Roster',
  collapseSection: 'Replegar {title}',
  expandSection: 'Desplegar {title}',
  rosterEmpty: 'Sense jugadors',
  rosterCount: '{n} jugadors',
  rosterCountOne: '1 jugador',
  rosterSplit: '{female} FMP / {male} MMP',
  rosterUnusedHint:
    "Aquest partit no preguntarà per aquests jugadors — per això calen estadístiques per jugador de {team}. El roster es desa amb l'equip igualment.",
  rosterUnsavedHint:
    "{team} encara no està desat. El seu roster es desa quan comenci el partit, o desa l'equip ara.",
  rosterSaveTeam: 'Desar {team}',
  rosterMissingNudge:
    'Recomanat: afegeix el roster de {team} a Equips abans de començar. També es poden afegir jugadors durant el partit.',
  rosterHelp:
    'Pots afegir jugadors amb el partit ja en marxa — no cal omplir tot el roster abans de començar.',
  playerNumber: '#',
  playerName: 'Nom',
  addPlayer: 'Afegir',
  removePlayer: 'Treure',
  confirmRemovePlayerTitle: 'Treure jugador?',
  confirmRemovePlayer: 'Vols treure {name} de {team}?',
  confirmRemovePlayerInGame:
    "El que ja s'hagi registrat al seu nom en aquest partit el conserva al registre i a l'informe.",
  btnRemovePlayer: 'Treure',
  duplicatePlayer: 'Aquest jugador ja és al roster',
  close: 'Tancar',
  noPlayersYet: "Encara no s'han afegit jugadors.",
  rosterImportBtn: 'Enganxar / importar',
  rosterImportTitle: 'Importar roster — {team}',
  rosterImportHint:
    "Enganxa la llista de jugadors a sota, o tria un fitxer de text amb el mateix format. Un jugador per línia: número i nom, només el nom, o només el número. Afegeix MMP o FMP al final d'una línia per marcar aquest jugador.",
  rosterImportTextareaLabel: 'Jugadors a importar',
  rosterImportPlaceholder: '12 John Doe MMP\n23 FMP\nJohn Doe',
  rosterImportFileBtn: 'Tria un fitxer',
  rosterImportFileHint: 'Només text pla (.txt)',
  rosterImportFileError: "No s'ha pogut llegir el fitxer.",
  rosterImportFileType: 'Només es poden importar fitxers de text (.txt), amb el format de dalt.',
  rosterImportFound: '{count} jugadors trobats',
  rosterImportNone: 'Encara no es reconeix res.',
  rosterImportNoName: 'Sense nom',
  rosterImportSkipped: "{count} línies no s'han pogut llegir i s'han descartat",
  rosterImportDuplicates: '{count} ja són al roster',
  rosterImportReplace: 'Substituir el roster actual ({count})',
  rosterImportApply: 'Importar {count}',
  assistDialogTitle: 'Qui ha anotat per {team}?',
  callahan: 'Callahan',
  goalPromptBtn: 'Anotador {score}',
  goalStepAssist: "Qui l'ha llançat?",
  goalStepScorer: "Qui l'ha agafat?",
  goalDontKnow: 'No ho sé',
  goalChangeAssist: 'Canviar',
  goalSummaryAssist: 'Assistència: {name}',
  goalSummaryNoAssist: 'Assistència: desconeguda',
  playerSortAria: 'Ordenar jugadors per {order}',
  playerSortName: 'nom',
  playerSortNumber: 'dorsal',
  stoppageDialogTitle: 'Què ha aturat el joc?',
  stoppageDialogHint:
    'Les aturades per lesió o tècniques no aturen el rellotge de partit de bon principi. El SOTG sí. En tots dos casos, el rellotge del pull, del temps mort i del call esperen que el joc es reprengui.',
  stoppageKind_injury: 'Lesió',
  stoppageKind_technical: 'Tècnica',
  injuryDialogTitle: "Qui s'ha lesionat?",
  injuryDialogHint:
    "Opcional — selecciona tothom que s'hagi lesionat, de qualsevol equip, o omet-ho i registra només la lesió.",
  injuryOtherTeamToggle: 'Marcar també {team} com a lesionat (sense jugador)',
  injuryTeamStoppageTitle: 'Lesió — de quin equip?',
  injuryTeamStoppageHint: "Opcional — també pots ometre l'equip.",
  technicalStoppageTitle: "Aturada tècnica — qui l'ha cantada?",
  technicalStoppageHint:
    "Material, interferència externa i similars. Opcional — també pots ometre l'equip.",
  btnNoTeam: 'Sense equip',
  sotgStoppageTitle: "Aturada de SOTG — qui l'ha cantada?",
  sotgStoppageHint: "Obligatori per aplicar l'aturada — cancel·la per no aturar el rellotge.",
  turnoverDialogTitle: 'Pèrdua',
  turnoverDialogHint: 'Opcional — pots ometre-ho i només registrar la pèrdua.',
  whoTurnedOver: '{team} — qui ha perdut el disc? (drop, mal passi, stall)',
  whoDefended: "{team} — qui l'ha forçat? (bloqueig, bona defensa)",
  btnSave: 'Desar',
  assistedBy: 'assistència: {name}',
  assistLabel: 'Assistència',
  turnoverBy: 'pèrdua: {name}',
  defenseBy: 'D: {name}',

  field: 'Camp {n}',
  half1: '1a part',
  half2: '2a part',
  gameClock: 'Rellotge del partit',
  timeBeforeGame: "Temps fins a l'inici",
  pullTimer: 'Temps de pull',
  pointClock: 'Rellotge del punt',
  btnClockView: 'Canviar entre el rellotge del punt i el temps de possessió',
  timeoutTimer: 'Temps mort',
  halftimeTimer: 'Half',
  waterBreakTimer: 'Hidratació',
  pauseLabel: 'En pausa',
  pullThrown: 'Pull llançat',
  openReport: "Obrir l'informe",
  btnPauseGame: 'Pausar partit',
  btnResumeGame: 'Reprendre partit',
  confirmPauseGame:
    "Només aturis el partit per una aturada d'esperit (SOTG), una aturada tècnica de torneig, una aturada prolongada o mal temps. El rellotge s'aturarà fins que el reprenguis.",
  confirmPauseGameTitle: 'Pausar el partit?',
  btnPauseGameConfirm: 'Pausar partit',
  btnStoppage: 'Aturada',
  btnTurnover: 'Pèrdua',
  btnTurnoverHold: 'Pèrdua — mantén premut per desfer',
  btnPass: 'Passada completada — mantén premut per desfer',
  btnStoppageSotg: 'Aturada o SOTG',
  btnSotg: 'SOTG',
  btnEndHalftime: 'Fi del descans',
  btnEndWaterBreak: 'Fi de la pausa',
  btnWaterBreak: "Pausa d'hidratació",
  waterBreakHint:
    'Una pausa per beure entre punts. No gasta el temps mort de cap equip i dura fins que la acabes tu.',
  btnSettings: 'Ajustos',
  btnLog: 'Registre',

  // Microetiquetes de la fila d'accions: en anglès en tots els idiomes a posta —
  // el vocabulari d'Ultimate ja és anglès a les pistes catalanes i espanyoles, i
  // així l'amplada dels botons és idèntica en els tres.
  lblStoppage: 'Stoppage',
  lblTurn: 'Turn',
  lblPass: 'Pass',
  lblCall: 'Call',
  lblLog: 'Log',

  // El paginador d'estadístiques en directe del buit reservat (StatsSlot).
  // Etiquetes de 9px: millor escurçar el terme que deixar que es parteixi — els
  // termes hold/break/turn són els que se senten a les pistes catalanes.
  slotStatsLabel: 'Estadístiques en directe',
  slotHolds: 'Holds',
  slotBreaks: 'Breaks',
  slotBreakCh: 'Op. brk',
  slotTurns: 'Turns',
  slotPasses: 'Passades',
  slotThisPoint: 'Aquest punt · {n} pèrdues',
  slotAvgHold: 'mitjana {time}',
  slotPagePossession: 'Possessió per punt',
  slotPageTeam: "Xifres d'equip",
  slotPagePace: "Ritme d'aquest punt",
  slotPrev: 'Estadística anterior',
  slotNext: 'Estadística següent',

  btnEndGame: 'Fi del partit',
  btnEndTimeout: 'Fi del temps mort',

  menuTitle: 'Menú',
  menuNewGame: 'Començar un partit nou',
  menuGameSetup: 'Configuració del partit',
  teamNameRequired: 'Els dos equips necessiten un nom',
  btnSaveChanges: 'Desar els canvis',
  setupTeamLoadNote:
    "En desar es carrega el roster de {team}. Els jugadors actuals conserven el nom en tot el que ja s'ha registrat.",
  setupTeamNewNote: '"{team}" es desarà com a equip nou.',
  menuGuide: 'Guia per a principiants',
  menuReport: 'Informe fins ara',
  menuRoster: 'Roster',
  menuLine: 'Línia',
  btnBackToGame: 'Tornar al partit',
  reportPageTitle: 'Informe',

  setupScheduled: 'Previst',
  setupStarted: 'Començat',
  setupBreak: 'Descans',
  setupDuration: 'Durada',
  setupNoCap: 'Sense CAP',
  setupNoTimeouts: 'No hi ha temps morts en aquest partit.',
  setupNoHalf: 'No hi ha descans en aquest partit.',
  setupNoWin: 'Sense límit de punts ni de temps: acaba el partit des del menú quan acabeu.',
  setupSidesNote: 'Els equips canvien de costat després de cada punt, i un altre cop al descans.',
  setupCapInForce: "Ja s'ha aplicat un CAP: el partit és ara a {n}.",
  confirmEndGame: "Vols acabar el partit ara i obrir l'informe?",
  confirmEndGameTitle: 'Acabar el partit?',
  confirmLeaveGame:
    'Tornaràs a la configuració del partit. Es perdran el marcador i el temps actuals.',
  confirmLeaveGameTitle: 'Sortir del partit?',
  btnLeaveGameConfirm: 'Sortir',
  crashTitle: 'Alguna cosa ha anat malament',
  crashMessage:
    'L’app ha tingut un problema i no pot mostrar aquesta pàgina. Recarrega-la per tornar-ho a provar.',
  crashGameKept:
    'El partit està desat. En recarregar hi tornaràs: comprova que hi hagi l’últim que vas anotar.',
  crashAgain: 'Si aquesta pàgina torna a sortir, obre l’app sense aquest partit.',
  btnReload: 'Recarrega',
  btnOpenWithoutGame: 'Obre sense aquest partit',
  btnGoToSetup: 'Ves a la configuració',
  crashLeaveTournament:
    'Tornaràs a la configuració del partit. El partit es queda en aquest telèfon, amb el que falti per enviar. Si no ha acabat, obre el seu enllaç d’anotador per continuar-lo.',
  crashLeaveFiled: 'Tornaràs a la configuració del partit. El partit es queda a l’historial.',
  btnCancel: 'Cancel·lar',
  btnConfirm: 'Acabar partit',
  btnDone: 'Fet',
  timeoutsLeft: '{n} temps morts restants',
  currentRatio: 'Ràtio: {gender}',
  pullChip: 'Pull: {team} ({side})',
  halfCapChip: 'Half a {n}',
  gameCapChip: 'Partit a {n}',
  halfCapChipRange: 'Half a {a} o {b}',
  gameCapChipRange: 'Partit a {a} o {b}',
  universePointChip: 'Universal a {n}',
  capTargetTitleHalf: 'On acaba el half?',
  capTargetTitleGame: 'On acaba el partit?',
  capTargetHint:
    "Ho decideix el punt que s'estava jugant quan va sonar la botzina. Ajusta'l tu si el gol es va anotar abans de la botzina.",
  capTargetOption: 'A {n}',
  sideLeft: 'Esquerra',
  sideRight: 'Dreta',

  // Calls — el diàleg darrere el botó del globus de diàleg. Tot el que hi ha dins
  // respon a una sola pregunta («què s'ha cantat?»), i per això el travel hi va i
  // les pèrdues, les aturades i els esdeveniments no.
  callDialogTitle: "Què s'ha cantat?",
  callDialogHint: 'Registrar un call no canvia el marcador ni el rellotge.',
  btnTravel: 'Travel',
  btnNote: 'Esdeveniment',
  callKind_foul: 'Falta',
  callKind_stallOut: 'Stall out',
  callKind_pick: 'Pick',
  callKind_discDown: 'Disc a terra',
  callKind_out: 'Fora',
  callKind_offside: 'Off-side',
  callKind_generic: 'Call',
  callTeamTitle: "{kind} — qui l'ha cantat?",
  callTeamHint: 'Després indica com ha acabat amb els botons que apareixen sobre els rellotges.',
  travelTeamTitle: "Travel — qui l'ha cantat?",
  travelTeamHint: 'Es registra en triar un equip — no cal res més.',
  callResolution_accepted: 'Acceptada',
  callResolution_contested: 'Discutida',
  callResolution_retracted: 'Retirada',
  callResolvedIn: 'resolta en {n}s',
  callBlockedPending: 'Resol primer el call en curs.',
  callBlockedPull: 'Els calls necessiten que es llenci el pull abans.',
  stoppagePending: "{kind} — el joc encara no s'ha reprès.",
  btnStoppageResolved: 'El joc pot continuar',
  noteTitle: 'Esdeveniment',
  noteHint:
    'Qualsevol cosa digna de recordar — un layout increïble, un drac sobrevolant el camp...',
  notePlaceholder: 'Què ha passat?',

  // Targeta de senyal (sobre el marcador) — el senyal oficial WFDF a fer
  handSignal: 'Senyal de mà',
  signal_goal: 'Gol',
  signal_timeout: 'Temps mort',
  signal_stoppageInjury: 'Aturada per lesió',
  signal_stoppageTechnical: 'Aturada tècnica',
  signal_sotg: "Aturada d'esperit",
  signal_ratioMale: 'Ràtio: Nois',
  signal_ratioFemale: 'Ràtio: Noies',
  signal_whistle1: 'Un xiulet',
  signal_whistle2: 'Dos xiulets',
  signal_whistle3: 'Tres xiulets',
  signal_universePoint: 'Universal',
  signal_travel: 'Travel',
  signal_foul: 'Falta',
  // El WFDF no té pictograma propi de stall out; el senyal de temps és el més semblant.
  signal_stallOut: 'Stall out',
  signal_pick: 'Pick',
  signal_discDown: 'Disc a terra',
  signal_out: 'Fora',
  signal_offside: 'Off-side',
  signal_call: 'Joc aturat',
  signal_accepted: 'No discutida',
  signal_contested: 'Discutida',
  signal_retracted: 'Retirada',

  // Missatges per cridar (verd) — les paraules exactes, junt amb el senyal
  say_startSoon: '«Un minut per començar!»',
  say_gameOn: '«Game on!»',
  say_secondHalf: '«Segona part — game on!»',
  say_score: '«{a} {as}, {b} {bs}!»',
  say_halfAt: '«{a} {as}, {b} {bs} — half a {halfN}!»',
  say_gameAt: '«{a} {as}, {b} {bs} — partit a {n}!»',
  say_ratio: '«Següent punt: {gender}!»',
  say_scoreCorrection: '«Correcció — {a} {as}, {b} {bs}!»',
  say_discIn: '«Disc dins!»',
  say_timeout: '«Temps mort, {team}!»',
  say_timeIn: '«Temps — es reinicia el compte del servei!»',
  say_playRestart: '«Joc — disc en joc!»',
  say_injury: '«Lesió — atureu el joc!»',
  say_technicalStoppage: '«Aturada tècnica!»',
  say_spirit: "«Aturada d'esperit!»",
  say_halftime: '«Half! Pull de {halfTeam} des de la {halfSide}!»',
  say_waterBreak: "«{a} {as}, {b} {bs} — pausa d'hidratació!»",
  say_waterBreakDue: "«S'ha acabat la pausa — tots dos equips a la línia!»",
  say_waterBreakOver: '«Temps dins — el rellotge del pull torna a començar!»',
  say_timeCap: '«Time cap — partit a {n}!»',
  say_timeCapFinish: "«Temps! Acabeu aquest punt — el partit s'acaba després.»",
  say_timeCapPending: '«Time cap — acabeu aquest punt!»',
  say_halfCap: '«Half cap — half a {halfN}!»',
  say_halfCapNone: "«Half després d'aquest punt!»",
  say_halfCapPending: '«Half cap — acabeu aquest punt!»',
  say_gameOver: '«Fi del partit — {a} {as}, {b} {bs}!»',
  say_universePoint: '«{a} {as}, {b} {bs} — universal!»',
  say_travel: '«Travel!»',
  say_callFoul: '«Falta — {team}!»',
  say_callStallOut: '«Stall out — {team}!»',
  say_callPick: '«Pick — {team}!»',
  say_callDiscDown: '«Disc a terra — {team}!»',
  say_callOut: '«Fora — {team}!»',
  say_callOffside: '«Off-side — {team}!»',
  say_callGeneric: '«Call de {team} — joc aturat!»',
  say_callFoulNoTeam: '«Falta!»',
  say_callStallOutNoTeam: '«Stall out!»',
  say_callPickNoTeam: '«Pick!»',
  say_callDiscDownNoTeam: '«Disc a terra!»',
  say_callOutNoTeam: '«Fora!»',
  say_callOffsideNoTeam: '«Off-side!»',
  say_callGenericNoTeam: '«Call — joc aturat!»',
  say_resolutionAccepted: '«No discutida — continueu jugant!»',
  say_resolutionContested: '«Discutida — el disc torna al llançador!»',
  say_resolutionRetracted: '«Retirada — continueu jugant!»',

  // Línia d'estat (ambre) — què passa ara i què cal fer
  now_setup: 'Prem «Començar partit» quan els equips estiguin preparats per al pull.',
  now_awaitingStart:
    "Esperant l'hora d'inici programada. El joc es desbloquejarà automàticament, o prem «Començar partit» per començar abans.",
  now_awaitingPull: "Els equips s'estan alineant. Prem «Pull llançat» en el moment del llançament.",
  now_discInPlay: "Disc en joc. Toca el panell de l'equip quan anoti a la zona contrària.",
  now_awaitingPullCap:
    "Els equips s'estan alineant. Prem «Pull llançat» en el moment del llançament. Toca l'objectiu de dalt si el gol va ser abans de la botzina.",
  now_discInPlayCap:
    "Disc en joc. Toca el panell de l'equip quan anoti a la zona contrària. Toca l'objectiu de dalt si el gol va ser abans de la botzina.",
  now_awaitingPullRatio:
    "Els equips s'estan alineant. Prem «Pull llançat» en el moment del llançament. Mantén el senyal fins que t'asseguris que les línies estan ben muntades.",
  now_awaitingPullCapRatio:
    "Els equips s'alineen. Prem «Pull llançat» quan es llanci el disc. Toca l'objectiu de dalt si el gol va ser abans de la botzina. Mantén el senyal fins que les línies estiguin a punt.",
  now_timeout: 'Temps mort en curs. Acaba sol, o prem «Fi del temps mort».',
  now_toReady30: "El temps mort s'acaba — 30 segons perquè l'atac estigui llest. Un xiulet als 30.",
  now_toReady15: "15 segons perquè l'atac estigui llest. Dos xiulets quan s'esgoti el temps.",
  now_toReady0: "L'atac hauria d'estar llest — tres xiulets i el disc entra en joc.",
  now_halftime:
    "Descans — pull de {halfTeam} des de la {halfSide} per començar la segona part. Es reprèn sol quan s'acabi el temps, o prem «Fi del descans» si tots dos equips estan llestos abans.",
  now_halftimeWarn:
    "Un minut per a la segona part — pull de {halfTeam} des de la {halfSide}. Un xiulet — els equips haurien d'anar-se preparant.",
  now_waterBreak:
    "Pausa d'hidratació — el rellotge del partit continua corrent. Prem «Fi de la pausa» quan tots dos equips siguin a la línia; l'app t'avisa quan es compleix el temps.",
  now_waterBreakDue:
    "S'ha complert el temps de la pausa — envia tots dos equips a la línia i prem «Fi de la pausa».",
  now_stoppagePending:
    'Aturada per {kind}. El rellotge del pull, del temps mort i del call estan en espera — prem «El joc pot continuar» sobre el rellotge tan bon punt el joc pugui seguir.',
  now_callPending:
    "{kind} — l'ha demanada {team}. El joc està aturat i el marcador bloquejat: prem «Acceptada», «Discutida» o «Retirada» sobre el rellotge quan els jugadors ho decideixin.",
  now_callPendingNoTeam:
    '{kind}. El joc està aturat i el marcador bloquejat: prem «Acceptada», «Discutida» o «Retirada» sobre el rellotge quan els jugadors ho decideixin.',
  now_callWaitCaptains:
    "{kind} — l'ha demanada {team}, 15 segons després. Els capitans haurien d'intervenir per ajudar a resoldre-la.",
  now_callWaitCaptainsNoTeam:
    "{kind}, 15 segons després. Els capitans haurien d'intervenir per ajudar a resoldre-la.",
  now_callWait:
    "Segueix sense resoldre als 45 segons — tres xiulets ara, i tres més als 60. La jugada s'hauria de tractar com a discutida. Resol-la sobre el rellotge tan bon punt els jugadors ho decideixin.",
  now_callWaitLong:
    "Segueix sense resoldre als 60 segons — sis xiulets fins ara. Repeteix la crida si el joc no s'ha reprès. Resol-la sobre el rellotge tan bon punt els jugadors ho decideixin.",
  now_paused: "Aturada d'esperit. Rellotge en pausa — prem «Reprendre partit» per continuar.",
  now_pauseManual: 'Partit en pausa. Rellotge aturat — prem «Reprendre partit» per continuar.',
  now_stoppageClockStopped:
    'Partit aturat: la parada porta més de 2 minuts. Prem «Reprendre partit» quan el joc pugui continuar.',
  now_finished: 'Partit acabat.',
  now_pull45: "Un xiulet — 45 segons. Els equips s'han de preparar.",
  now_pull60: 'Dos xiulets — 60 segons. Els equips han de senyalar que estan llestos.',
  now_pull75: "Tres xiulets — 75 segons. El pull S'HA de llançar ja.",
  now_universePoint: 'Universal — {a} {as}, {b} {bs}. El proper gol acaba el partit!',

  assist_blocked_gameNotStarted: 'El partit encara no ha començat.',
  assist_blocked_pullNotThrown: 'Prem «Pull llançat» primer — el disc no és en joc.',
  assist_blocked_gamePaused: 'Marcador bloquejat mentre el joc està en pausa.',
  assist_blocked_timeoutActive: 'No disponible durant un temps mort.',
  assist_blocked_halftimeActive: 'No disponible durant el half.',
  assist_blocked_waterBreakActive: "No disponible durant una pausa d'hidratació.",
  assist_blocked_waterBreakNotNow:
    "Una pausa d'hidratació només es pot demanar entre punts: després d'un gol i abans que es llanci el pull.",
  assist_blocked_minScoreZero: 'El marcador no pot baixar de 0.',
  assist_blocked_notLastScorer: "Només es pot desfer l'últim gol (mantén premut aquell equip).",
  assist_blocked_gameFinished: 'El partit ha acabat.',
  assist_blocked_nothingToUndo: 'Encara no hi ha cap gol per desfer.',
  assist_blocked_callPending: 'Resol primer la falta pendent.',
  assist_blocked_stoppageInProgress:
    'Ja hi ha una aturada en curs — resol-la abans de cantar-ne una altra.',
  assist_blocked_timeoutLastFive: 'No es permeten temps morts en els últims 5 minuts.',
  assist_blocked_timeoutNoneLeft: 'Aquest equip no té temps morts restants.',
  assist_blocked_timeoutNotNow: 'Els temps morts només es poden demanar durant el joc.',
  assist_blocked_noTurnoverToUndo: 'No hi ha cap pèrdua per desfer en aquest punt.',
  assist_blocked_noPassToUndo: 'No hi ha cap passada per desfer en aquest punt.',
  assist_blocked_lineNotTracked: 'El seguiment de línies està desactivat en aquest partit.',
  assist_blocked_lineNextNotNow: 'La línia següent només es pot registrar mentre es juga un punt.',

  reportStarted: 'Inici: {time}',
  reportFinished: 'Fi: {time}',
  reportDuration: 'Durada: {duration}',
  timeInPlace: '{time}, hora a {place}',
  finalScore: 'Marcador final',
  statHolds: 'Holds',
  statClean: 'Nets',
  statTurnovers: 'Pèrdues',
  statPasses: 'Passades',
  statPassesPerPossession: 'Per possessió',
  statBreaks: 'Breaks',
  statTimeouts: 'Temps morts',
  statPossessionsScored: 'Possessions amb gol',
  reportTeamsTitle: 'Equips',
  playerStatsTeamLabel: 'Equip',
  playerStatsViewLabel: 'Dades',
  playerStatsTitle: 'Estadístiques de jugadors',
  filterAllTeams: 'Tots',
  colPlayer: 'Jugador',
  colGoals: 'Gols',
  colAssists: 'Assistències',
  colTotal: 'Total',
  unassignedPlayers: 'Sense registrar',
  // Les tres vistes de la taula de jugadors, en pastilles només quan el seguiment
  // de línies està actiu. Les capçaleres han de cabre en una taula de l'ample d'un
  // mòbil, així que són abreviatures amb el text complet a `title`.
  viewScoring: 'Anotació',
  viewPlaying: 'Joc',
  viewPossession: 'Possessió',
  colPointsPlayed: 'Pts',
  colPointsPlayedFull: 'Punts jugats',
  colOPoints: 'O',
  colOPointsFull: 'Punts en atac',
  colDPoints: 'D',
  colDPointsFull: 'Punts en defensa',
  colWon: 'Guanyats',
  colWonFull: 'Punts guanyats estant al camp',
  colLost: 'Perduts',
  colLostFull: 'Punts perduts estant al camp',
  colHolds: 'Holds',
  colBreaks: 'Breaks',
  colTurns: 'Turns',
  colTurnsFull: 'Pèrdues en què aquest jugador ha perdut el disc',
  colDefenses: 'D',
  colDefensesFull:
    "Pèrdues forçades per aquest jugador: blocatges i marcatges que han esgotat l'stall",
  reportFooterCredit: 'Aquest partit es va registrar amb:',
  // "Point by point" in the report — see state/pointsModel.ts.
  pointsTitle: 'Punt a punt',
  pointsColLine: 'Línia',
  pointsColOHeld: 'Holds (O)',
  pointsColDBroken: 'Breaks (D)',
  pointHold: 'Hold',
  pointBreak: 'Break',
  pointNotFinished: 'Sense acabar',
  pointInPlay: '{d} en joc',
  pointTurns: '{n} pèrdues',
  pointTurnsOne: '1 pèrdua',
  pointNoTurns: 'Sense pèrdues',
  pointPasses: '{n} passades',
  pointPassesOne: '1 passada',
  pointTeamPasses: '{passes} de {team}',
  pointLineName: 'Línia {name}',
  pointPull: 'Pull per a {team}',
  pointOpen: 'en possessió',
  pointFlagSotg: 'SOTG',
  pointsOpenAll: 'Obrir tots els punts',
  pointsFoldAll: 'Plegar tots els punts',
  btnFullLog: 'Logs',
  fullLogTitle: 'Logs',
  colClock: 'Rellotge',
  colScore: 'Marcador',
  colEvent: 'Esdeveniment',
  colTeam: 'Equip',
  colDetail: 'Detall',
  colActions: 'Accions',
  btnEditEntry: 'Corregir aquesta entrada',
  btnDeleteEntry: 'Esborrar aquesta entrada',
  logEditHint:
    'Això només corregeix l’historial: el marcador, el rellotge i la possessió no canvien.',
  logEditCallTitle: '{kind} — corregir la senyalització',
  whoCalled: 'Qui la va senyalar',
  howResolved: 'Com va acabar',
  logLasted: 'ha durat {n}s',
  logPullTook: 'Tirat després de {n}s',
  logPointLasted: 'en {d}',
  copyReport: 'Copiar',
  copied: 'Copiat!',
  copyFailed: "No s'ha pogut copiar — torna-ho a provar",
  copyReportText: 'Copiar text',
  sharedCannotShow:
    "Aquest partit no es pot mostrar amb aquesta versió de l'app. Tanca i torna a obrir l'app per actualitzar-la, i obre l'enllaç de nou.",
  shareGame: 'Compartir',
  shareCopyLink: 'Copiar enllaç',
  sharePreparing: 'Preparant…',
  shareTapAgain: 'A punt — toca per compartir',
  shareCopyTapAgain: 'A punt — toca per copiar',
  shareFailed: "No s'ha pogut compartir — torna-ho a provar",
  sharedLoading: 'Obrint el partit…',
  sharedNotFoundTitle: 'Partit no trobat',
  sharedNotFound:
    "Aquest enllaç no porta a cap partit. Potser està mal escrit, o el partit s'ha esborrat o ha caducat.",
  sharedUnreachable: "No s'ha pogut carregar el partit. Comprova la connexió i torna-ho a provar.",
  sharedNewerVersion:
    "Aquest partit es va compartir des d'una versió més nova de l'app. Tanca i torna a obrir l'app per actualitzar-la, i obre l'enllaç de nou.",
  btnRetry: 'Torna-ho a provar',
  newGame: 'Nou partit',
  event_gameStart: 'Inici del partit',
  event_goal: 'Gol',
  // Appended to the event name of a goal scored by the team that pulled. English in
  // every dictionary on purpose, like the action row's `lbl*` keys: "break" is the
  // word used on Spanish and Catalan fields too. Do not translate it.
  logBreak: '(break)',
  event_undo: 'Correcció del marcador (desfer)',
  event_latePull: 'Pull tardà (>75s)',
  event_timeout: 'Temps mort',
  event_timeoutEnd: 'Fi del temps mort',
  event_stoppage: 'Aturada',
  event_stoppageResolved: 'Aturada resolta',
  event_stoppageClockStopped: 'Rellotge del partit aturat (parada de més de 2 min)',
  event_turnover: 'Pèrdua',
  event_undoTurnover: 'Correcció de possessió (desfer)',
  event_travel: 'Travel',
  event_call: 'Call',
  event_callResolved: 'Call resolt',
  event_note: 'Esdeveniment',
  event_sotgStart: 'Aturada SOTG (rellotge en pausa)',
  event_sotgEnd: "Fi de l'aturada SOTG",
  event_pauseStart: 'Partit en pausa (rellotge aturat)',
  event_pauseEnd: 'Partit reprès',
  event_halftimeStart: 'Half',
  event_halftimeEnd: 'Inici de la segona part',
  event_waterBreakStart: "Pausa d'hidratació",
  event_waterBreakEnd: "Fi de la pausa d'hidratació",
  event_timeCap: 'CAP de temps assolit',
  event_halfTimeCap: 'CAP de half assolit',
  event_capTargetSet: 'Objectiu ajustat a mà',
  event_gameEnd: 'Fi del partit',

  // Guia
  guideTitle: 'Guia per a principiants',
  guideSubtitle: 'Una guia per a qui anota per primer cop',
  guideBackShort: 'Enrere',
  guideIntro:
    "No cal saber d'Ultimate Frisbee per portar el marcador amb aquesta aplicació. Segueix aquests passos en ordre: durant el partit l'aplicació et diu què està passant, què has de fer i les paraules exactes que has de cantar.",
  guideScreenshotNote:
    "Les captures de pantalla són en anglès. L'aplicació fa servir l'idioma que triïs a dalt.",

  guideSportTitle: "L'esport en un minut",
  guideSportBody:
    "Dos equips de set es passen un disc. Un equip anota un punt quan un dels seus jugadors atrapa el disc dins de la zona d'anotació que ataca. Ningú pot córrer amb el disc a la mà, i si el disc cau a terra o l'intercepta l'altre equip, la possessió canvia allà mateix.",
  guideSportPull:
    "Cada punt comença amb un pull: l'equip que defensa llança el disc cap a l'altra banda del camp, com una treta inicial. Després de cada gol els equips canvien de banda i l'equip que acaba d'anotar fa el pull a l'altre.",
  guideSportRole:
    'No hi ha àrbitres: els mateixos jugadors canten les seves faltes i les resolen entre ells. Tu tampoc arbitres. Portes el marcador i els rellotges, i anuncies les poques coses que els dos equips necessiten sentir: el compte del pull, el marcador, la ràtio de gènere, el half, els CAP i el final del partit.',

  guideStep1Title: 'Configura el partit',
  guideStep1Body:
    "La primera pantalla descriu el partit que vas a anotar. Gairebé tot ve ja omplert: normalment només has d'escriure els noms dels dos equips.",
  guideStep1Template: 'Plantilla',
  guideStep1TemplateBody:
    'Gespa i Platja omplen totes les regles de sota amb els valors habituals d\'aquella superfície, i deixen les estadístiques com estiguin. Si el teu torneig en fa servir unes altres, canvia els camps i prem "Desar plantilla" al costat del títol de la secció per reutilitzar-les el proper cop — una plantilla que desis també recorda què registra aquest partit.',
  guideStep1Division: 'Divisió',
  guideStep1DivisionBody:
    "Open, Femení o Mixta. La mixta afegeix la ràtio de gènere, que hauràs d'anunciar cada punt (pas 7).",
  guideStep1Teams: 'Noms i colors dels equips',
  guideStep1TeamsBody:
    'Escriu cada nom, o tria un equip que hagis desat abans. Tria un color semblant al de les samarretes de cada equip: els panells del marcador van pintats amb aquests colors tot el partit, així no has de recordar mai quina banda és quina.',
  guideStep1Players: 'Estadístiques',
  guideStep1PlayersBody:
    'Dues preguntes. Primer, activa Estadístiques si vols alguna cosa més que el marcador — apagat, l\'app porta el marcador, els rellotges i la ràtio, i registra faltes, travellings i aturades tècniques sense equip. Encès, tria el detall: "Equip" ho atribueix tot a un equip, sense necessitat de roster; "Jugador" atribueix gols, assistències, pèrdues i lesions a un jugador concret un cop afegeixis el roster a la targeta Partit, per a un equip o per a tots dos. Segon, els interruptors de sota: què registra realment aquest partit. Pèrdues afegeix el botó Turn a la pantalla de joc; la resta pregunten qui ha marcat, qui ha perdut el disc i qui ha jugat cada punt. Activa els que puguis seguir i deixa la resta apagats.',
  guideStep1Time: "Hora d'inici prevista",
  guideStep1TimeBody:
    "Opcional. Marca-ho i l'aplicació fa el compte enrere fins a l'hora d'inici i desbloqueja el joc sola quan arriba.",

  guideStep2Title: 'Anota el sorteig',
  guideStep2Body:
    "Abans del partit els dos capitans llancen un disc a l'aire. Qui guanya tria rebre el pull o la banda que vol defensar, i l'altre es queda amb l'opció restant. Pregunta'ls què han decidit i anota-ho aquí: l'aplicació ho necessita per saber qui fa el pull, cap a on ataca cada equip i com es col·loca el marcador.",
  guideStep2Offense: 'Equip que rep el primer pull',
  guideStep2OffenseBody:
    "L'equip que atrapa o recull el pull. Ataca primer; l'altre equip fa el pull.",
  guideStep2Side: "Equip que comença a l'esquerra",
  guideStep2SideBody:
    "L'esquerra tal com veus el camp des d'on ets. Aquest equip es queda a l'esquerra del marcador tot el partit, encara que els equips canviïn de banda a cada punt.",
  guideStep2Ratio: 'Ràtio de gènere inicial',
  guideStep2RatioBody:
    'Només en mixt: si el primer punt es juga amb majoria de noies o de nois al camp.',

  guideStep3Title: 'Comprova com acaba el partit',
  guideStep3Body:
    "Un partit acaba quan un equip arriba al marcador objectiu o quan s'acaba el temps, el que passi abans. Si no ho tens clar, llegeix aquests camps als capitans: ells ho sabran.",
  guideStep3Score: 'Punts i temps',
  guideStep3ScoreBody:
    "El marcador objectiu i quants minuts dura el partit. El rellotge corre des del primer pull fins al final i no s'atura ni als temps morts ni al half. Per a un entrenament, desactiva la secció: el partit no té marcador objectiu ni límit de temps, i l'acabes des del menú.",
  guideStep3Cap: 'CAP',
  guideStep3CapBody:
    "Què passa quan s'acaba el temps, i mai passa a mig punt. Suposem que el marcador va 9–7 quan s'arriba al límit de temps: el punt que s'està jugant s'acaba primer, exactament com si no hi hagués CAP. Només quan aquell punt acaba s'aplica el CAP, sobre el marcador que hi hagi en aquell moment. Si acaba 10–7, \"CAP +1\" fixa l'objectiu en el marcador nou del que va guanyant més un: un partit a 11, no a 10. \"Sense CAP\" simplement acaba el partit allà, en 10–7. El CAP condicional només afegeix aquest punt extra si els dos marcadors segueixen prou a prop un cop acabat el punt. No ho has de calcular mai tu: l'aplicació xiula quan s'acaba el temps, espera que acabi el punt i llavors et mostra l'objectiu nou i et dóna les paraules que has de cantar.",
  guideStep3Half: 'Half',
  guideStep3HalfBody:
    'Les mateixes tres coses per a la primera part: el marcador que activa el half, el seu propi límit de temps i el seu propi CAP, a més de quant dura el descans.',
  guideStep3Water: "Pauses d'hidratació",
  guideStep3WaterBody:
    "Només per a dies de calor, i desactivades si el torneig no diu el contrari. Quan els oficials activen el protocol de calor solen anunciar pauses a marcadors fixos: «una quan el primer equip arribi a 4, i una altra a 12». Marca la casella, escriu aquests marcadors i l'app aturarà el partit per tu a cadascun. No gasten el temps mort de cap equip.",
  guideStep3Timeouts: 'Temps morts',
  guideStep3TimeoutsBody:
    'Quants en pot demanar cada equip i quant duren. Desmarca "Permetre temps morts" si en aquest torneig no n\'hi ha, i els botons desapareixen del panell.',
  guideStep3Start: 'Quan els dos noms estiguin posats, prem "Començar partit".',

  guideStep4Title: 'Coneix el panell',
  guideStep4Body:
    "És l'única pantalla que faràs servir durant el partit. Res del que hi ha aquí es pot prémer sense voler de manera irreversible.",
  guideTour1:
    "Número de camp, en quina part som i l'hora. El menú de la dreta conté la configuració amb què es juga el partit (on encara es poden corregir el camp, els noms dels equips i els seus colors), l'informe fins ara i la sortida del partit.",
  guideTour2:
    "Un panell per equip, pintat amb el color de l'equip. Aquí és on sumes gols (pas 5), i el botó de temps mort de cada equip és al cantó superior exterior del seu propi panell.",
  guideTour3:
    "Recordatoris del punt que està a punt de començar: qui fa el pull i des de quina banda, la ràtio de gènere i l'objectiu un cop anunciat.",
  guideTour4:
    'L\'únic botó que importa en aquell moment: aquí, "Pull llançat". Canvia a "Fi del temps mort", "Fi del descans" o "Reprendre partit" quan toca, i està buit mentre el disc és en joc.',
  guideTour5:
    "El rellotge del partit i, al costat, el segon rellotge: els segons des de l'últim gol entre punt i punt, o el compte enrere del temps mort o del half.",
  guideTour6:
    'Els botons que escriuen al registre: el registre, una aturada i un call, i a més Turn i Pass si el partit els registra.',
  guideTour7: "La barra d'ajuda: què cantar i què fer. Mira el pas 6.",
  guideTour8:
    "El petit botó de pausa al costat del rellotge del partit. Tota la resta —un temps mort, el half, una falta— ja funciona sense aturar-lo; prem això només per als casos extraordinaris que pregunta la confirmació: una aturada de SOTG, una aturada tècnica del torneig, una aturada prolongada o mal temps. El rellotge s'atura en el moment que confirmes, i queda aturat fins que reprens.",

  guideStep5Title: 'Jugar un punt',
  guideStep5Body:
    "Després de cada gol els equips van a les seves zones i es col·loquen. El segon rellotge compta els segons des que s'ha anotat el gol, i l'aplicació xiula per tu:",
  guideWhistle45: "45 s — un xiulet. Els dos equips haurien d'estar gairebé llestos.",
  guideWhistle60: "60 s — dos xiulets. Els dos equips han d'indicar que estan llestos.",
  guideWhistle75: "75 s — tres xiulets. El pull s'ha de llançar ja.",
  guideStep5Pull: 'Prem "Pull llançat"',
  guideStep5PullBody:
    'En el moment en què el disc surt de la mà de qui fa el pull. Això és el que arrenca el punt: fins que ho prems el marcador està bloquejat, perquè no hi pot haver gol abans del pull.',
  guideStep5Score: 'Toca un panell per anotar',
  guideStep5ScoreBody:
    "Quan un equip atrapa el disc a la zona que ataca, toca un cop el panell d'aquest equip. El marcador puja un i la barra de baix et dóna les paraules que has de cantar.",
  guideStep5Clock: 'El segon rellotge durant el punt',
  guideStep5ClockBody:
    'Quan prems «Pull llançat», aquell rellotge deixa de comptar el pull i passa a ser el rellotge del punt: quant fa que es juga aquest punt. Després del gol torna a comptar els segons fins al pull següent.',
  guideStep5Undo: 'Mantén premut un panell per treure un gol',
  guideStep5UndoBody:
    "Has tocat l'equip equivocat, o el gol al final no valia? Mantén premut el panell d'aquest equip aproximadament un segon i el gol desapareix. Un toc suma un, una pulsació llarga en treu un: així res baixa el marcador per accident. Només es pot desfer l'últim gol, i l'aplicació anuncia la correcció perquè els dos equips la sentin.",

  guideStep6Title: 'La barra de baix és el teu guió',
  guideStep6Green: 'Verda, amb un globus de diàleg',
  guideStep6GreenBody:
    "Les paraules exactes que has de cantar, en veu alta, ara mateix. Estan escrites tal com s'han de dir: només les has de llegir. Apareix uns segons i després s'aparta.",
  guideStep6Amber: 'Ambre',
  guideStep6AmberBody:
    'Què està passant i què hauries de fer. Hi és sempre quan no hi ha res a cantar, així que en cas de dubte, llegeix aquesta línia.',
  guideStep6Signal: 'El dibuix que apareix',
  guideStep6SignalBody:
    "Una targeta petita sobre els panells del marcador mostra el senyal oficial que has de fer amb les mans mentre anuncies. Desapareix sola i mai no s'empassa un toc destinat al panell de sota.",

  guideSignalsTitle: "Quan xiula l'app",
  guideSignalsIntro:
    "El xiulet és com mantens els jugadors al corrent del temps. L'app xiula per tu — i mostra la targeta de xiulet en aquell mateix moment — exactament en aquestes situacions, i en cap més. Xiula tu també per acompanyar, amb el nombre de xiulets que t'indica.",
  guideSignalHalf: "L'inici d'una part",
  guideSignalHalfBody:
    "Un xiulet en l'instant en què comença una part — el primer pull del partit i l'inici de la segona part. Com a avís, també xiules un cop un minut abans, però només quan hi ha una espera de la qual avisar: una hora d'inici programada o un descans de dos minuts o més.",
  guideSignalPoint: 'Abans de cada pull',
  guideSignalPointBody:
    "Després d'un gol, mentre els equips es col·loquen: un xiulet als 45 segons, dos als 60 i tres als 75 — el pull s'ha de llançar ja.",
  guideSignalTimeout: "El final d'un temps mort",
  guideSignalTimeoutBody:
    "Només si els temps morts s'han activat a la configuració — allà també es fixa quants en té cada equip i quant dura un, així que un temps mort pot ser més llarg o més curt que el valor per defecte de l'app. Un temps mort demanat abans del pull: un xiulet en el moment que acaba, i després arrenca de zero el compte normal de 45/60/75. Un temps mort demanat després del pull, amb el disc ja en joc, torna al joc amb un compte enrere al final: un xiulet 30 segons abans que l'atac hagi d'estar llest, dos als 15 i tres quan el disc entra en joc.",
  guideSignalWater: "El final d'una pausa d'hidratació",
  guideSignalWaterBody:
    "Un xiulet quan acabes una pausa d'hidratació, per cridar tots dos equips a la línia; després comença de zero el compte normal del pull de 45/60/75. Que es compleixi el temps de la pausa no es xiula: això és un avís per a tu, no per a ells.",
  guideSignalCall: "Una jugada que s'allarga",
  guideSignalCallBody:
    "Quan una falta, un pick, un travel, un stall, un fora de joc, un disc caigut o una jugada genèrica — o una lesió o aturada tècnica — segueix sense resoldre als 45 segons: tres xiulets, i tres més als 60 segons. Després res — l'app segueix comptant l'espera, però deixa de xiular.",
  guideSignalCap: 'Un cap, per temps',
  guideSignalCapBody:
    "Un xiulet en l'instant en què s'arriba al límit de temps, i un altre quan el punt en curs acaba i queda fixat el nou objectiu — pel partit i, per separat, per la part. Un objectiu que ja coneixies d'abans (per exemple, la part a 8) es continua anunciant un gol abans, però mai no se xiula — només xiula un objectiu que ha decidit el rellotge.",

  guideStep7Title: 'Ràtio de gènere (només en mixt)',
  guideStep7Body:
    'A les divisions mixtes, quantes noies i quants nois hi ha al camp està fixat per a cada punt i va canviant al llarg del partit. Els equips ho perden constantment, així que anunciar-ho és de les coses més útils que fas.',
  guideStep7Chip:
    "La ràtio del punt que ve es mostra en una etiqueta sobre els panells del marcador. Parpelleja quan canvia: canta-la perquè els dos equips es col·loquin bé. Toca l'etiqueta per tornar a mostrar el senyal de mans.",
  guideStep7Rules:
    "Si l'aplicació anuncia la ràtio es decideix a la configuració. Amb ABBA activat, segueix una seqüència fixa que alterna cada dos punts i te la diu cada vegada. Amb ABBA desactivat, els equips acorden la ràtio entre ells, així que no hi ha res a anunciar. Si no saps quina es fa servir, pregunta-ho als capitans.",

  guideStep8Title: 'Temps morts, half i CAP',
  guideStep8Timeout: 'Temps mort',
  guideStep8TimeoutBody:
    "Quan un equip en demana un, prem el botó petit del cantó superior del panell d'aquell equip; el número que hi ha al costat són els que li queden. Comença un compte enrere i l'aplicació xiula quan s'acaba. El rellotge del partit segueix corrent tota l'estona: és normal.",
  guideStep8Half: 'Half',
  guideStep8HalfBody:
    "L'aplicació canta el half sola tan bon punt un equip arriba al marcador del half, i mai al mig d'un punt. El descans és un compte enrere; prem \"Fi del descans\" si els dos equips estan llestos abans. Després els equips canvien de banda i l'aplicació t'ho diu.",
  guideStep8Water: "Pausa d'hidratació",
  guideStep8WaterBody:
    "Quan fa calor, els oficials afegeixen pauses perquè els jugadors beguin. Si es van configurar al pas 1, l'app les demana sola, als marcadors acordats, just després d'un gol. També en pots demanar una en qualsevol moment entre punts: prem la mà alçada i tria «Pausa d'hidratació». Aquesta no s'acaba sola: el rellotge compta cap amunt, es posa ambre quan es compleix el temps acordat i la barra et diu que enviïs tots dos equips a la línia. Prem «Fi de la pausa» quan hi siguin.",
  guideStep8Cap: 'CAP',
  guideStep8CapBody:
    "Quan s'arriba al límit de temps l'aplicació xiula, però l'objectiu encara no es fixa: el punt que s'està jugant s'acaba primer, exactament com si no hi hagués CAP. Només llavors calcula l'objectiu nou a partir d'aquell marcador ja acabat, el mostra en una etiqueta i et dóna la frase que has de cantar. No hi ha res a calcular.",
  guideStep8Universe: 'Punt universal',
  guideStep8UniverseBody:
    'Quan el gol següent guanya el partit, apareix un avís i la barra et dóna el cant. Anuncia-ho: els dos equips ho volen saber.',

  guideWaterTitle: "Les pauses d'hidratació per calor",
  guideWaterIntro:
    "Aquesta val la pena conèixer-la, perquè ets la persona a qui els capitans preguntaran per què s'atura el partit. Les pauses d'hidratació no són a les regles de joc, sinó a l'Apèndix de les Regles de l'Ultimate de la WFDF (2025-2028), a la secció B4.3, «Clima calent».",
  guideWaterWho: 'Qui ho decideix',
  guideWaterWhoBody:
    "Els oficials del torneig, jornada a jornada. La norma no fixa cap temperatura: són ells qui valoren el risc real, normalment amb un índex tèrmic que combina temperatura, humitat i vent (com el WBGT). Si decideixen que la calor és un risc per a la salut, estan obligats a informar-ne tots els capitans i comunicar el protocol que s'aplica (B4.3.1 i B4.3.2).",
  guideWaterAdjust: 'Què poden canviar',
  guideWaterAdjustBody:
    "Tres coses, quan les condicions es consideren extremes (B4.3.3): afegir pauses d'hidratació entre punts perquè els jugadors descansin i es rehidratin (B4.3.3.1), moure els horaris per evitar la franja més calorosa del dia, o suspendre el partit, temporalment o definitivament.",
  guideWaterPractice: "Com s'acostuma a aplicar",
  guideWaterPracticeBody:
    "La WFDF prefereix col·locar aquestes pauses a les transicions, en lloc de forçar temps morts a mitja part com fan altres normatives. A la pràctica, quan el protocol de calor s'activa abans de començar, els oficials introdueixen pauses d'hidratació obligatòries de 3 minuts que salten quan el primer equip arriba a una puntuació determinada, sovint als 4 i als 12 punts.",
  guideWaterTimeouts: 'Són gratis',
  guideWaterTimeoutsBody:
    "Una pausa decretada per l'organització no consumeix els temps morts reglamentaris de cap dels dos equips. Tots dos continuen tenint els que tenien, sigui quin sigui el motiu pel qual l'app acaba d'aturar el partit.",
  guideWaterYou:
    "Així doncs: pregunta als oficials en començar la jornada si el protocol de calor està actiu i a quins marcadors. Escriu aquests marcadors a la secció de pauses d'hidratació durant la configuració i l'app demanarà cada pausa per tu, just després del gol que hi arriba. Si se'n decreta una que no havies configurat, prem la mà alçada entre punts i tria «Pausa d'hidratació».",
  guideStep9Title: 'Apuntar el que passa',
  guideStep9Body:
    "La fila que hi ha sota els rellotges apunta qualsevol cosa que valgui la pena recordar: el globus de diàleg per a un call, la mà aixecada per a una aturada, les dues fletxes per a una pèrdua. Cap d'ells canvia el marcador ni l'objectiu: escriuen al registre i et diuen què anunciar.",
  guideStep9Calls:
    "Falta, Stall out, Pick, Off-side, Disc a terra, Call: alguna cosa que ha cantat un jugador. Apareixen tres botons sobre els rellotges: Acceptada, Discutida, Retirada. Pregunta als jugadors com ha acabat i prem el que correspongui; l'aplicació registra quant ha durat la discussió.",
  guideStep9Travel:
    'Travel: es canta a qui llança i es mou de manera il·legal. Es registra en un sol pas, sense seguiment.',
  guideStep9Turn:
    "Turn: només apareix quan el partit registra alguna cosa més que el marcador (pas 1): registra una pèrdua, perquè el disc canviï d'equip sense un gol. Des de la primera, una etiqueta «Possessió» al marcador indica qui té el disc durant cada punt. Mantén premut Turn per desfer l'última pèrdua del punt si l'has registrada per error.",
  guideStep9Stoppage:
    "Mà aixecada: lesió o tècnica (material, interferència externa...). El rellotge del partit segueix corrent. Quan el joc pugui continuar, prem «El joc pot continuar» per registrar quant ha durat l'aturada.",
  guideStep9Sotg:
    "SOTG: una aturada d'esperit, darrere d'aquesta mateixa mà aixecada. És l'única de les tres que pausa el rellotge del partit; prem \"Reprendre partit\" quan es reprengui el joc.",
  guideStep9StoppageAnytime:
    "La mà aixecada funciona en qualsevol moment del partit: entre punts, durant un temps mort o el descans, fins i tot enmig d'un call. El que estigués comptant (el pull, el temps mort, la discussió) es congela i segueix exactament on era quan el joc es reprèn. Només una aturada alhora: resol la que estigui oberta abans de cantar-ne una altra.",
  guideStep9Log:
    "El botó de llista obre tot el que s'ha registrat fins ara, en ordre, perquè puguis comprovar què has apuntat.",
  guideStep9Note:
    'Dins d\'aquesta llista, "Esdeveniment" afegeix text lliure per a qualsevol altra cosa que vulguis a l\'informe.',

  guideStep10Title: 'Final del partit',
  guideStep10Body:
    "L'aplicació acaba el partit sola quan un equip arriba a l'objectiu. Si l'has d'aturar abans, prem la ✕ del cantó superior esquerre, al costat del número de camp, i confirma.",
  guideStep10Report:
    "Després veus l'informe: el marcador, algunes estadístiques de cada equip i el partit punt a punt. Quan el partit ha acabat, «Compartir» envia a un xat un enllaç a aquest informe, amb el resultat, el camp i l'hora d'inici; qui l'obre veu aquest mateix informe. «Copiar text» ho converteix tot en text que pots enganxar en un missatge o un full de càlcul. Tots dos necessiten connexió a internet. «Nou partit» et torna a la configuració per al següent.",

  guideCheatTitle: 'Resum ràpid',
  guideCheatTap: "Tocar el panell d'un equip",
  guideCheatTapDo: 'Sumar un gol a aquell equip',
  guideCheatHold: 'Mantenir premut el panell',
  guideCheatHoldDo: "Treure l'últim gol d'aquell equip",
  guideCheatGreen: 'Barra verda',
  guideCheatGreenDo: 'Canta exactament el que hi posa',
  guideCheatAmber: 'Barra ambre',
  guideCheatAmberDo: 'Què està passant i què fer',
  guideCheatWhistle: 'Un / dos / tres xiulets',
  guideCheatWhistleDo: '45 / 60 / 75 segons des del gol',
  guideCheatChip: "Tocar l'etiqueta de la ràtio",
  guideCheatChipDo: 'Tornar a mostrar el seu senyal de mans',
  guideCheatLocked: 'El marcador no puja',
  guideCheatLockedDo: "No s'ha llançat el pull, o el joc està aturat",

  // Guia d'estadístiques — la segona pàgina, des del menú de la pantalla inicial.
  menuStatsGuide: 'Guia avançada',
  settingsTitle: 'Preferències',
  settingsVibration: 'Vibració',
  settingsVibrationHint:
    'Vibra en tocar Turn o Pass, sempre que la vibració del mòbil estigui activada.',
  settingsSound: 'So',
  settingsSoundHint: 'Reprodueix els xiulets.',
  settingsTheme: 'Tema',
  settingsThemeSystem: 'Sistema',
  settingsThemeLight: 'Clar',
  settingsThemeDark: 'Fosc',
  statsGuideTitle: 'Guia avançada',
  statsGuideSubtitle: 'Què registrar, com registrar-ho i què en surt al final',
  statsGuideIntro:
    "Aquesta pàgina dóna el joc per sabut. La guia per a principiants explica com portar el marcador i els rellotges; aquesta explica tot el que hi va a sobre: què pot registrar l'aplicació, què costa cada opció durant un punt i com llegir els números del final.",
  statsGuideNothingOn:
    "Tot és opcional i gairebé tot ve desactivat. L'aplicació porta un marcador perfectament vàlid amb tots els interruptors de sota apagats. El que activis decideix quins botons apareixen a la pantalla de joc i quines columnes existeixen a l'informe — res més canvia.",

  statsGuideModelTitle: 'Dues preguntes, no una',
  statsGuideModelBody:
    'La pantalla de configuració pregunta primer amb quant detall atribuir les coses i, per separat, quines coses registrar. Que siguin dues preguntes és el que et permet anotar gols i assistències de tot un torneig sense posar mai el botó de pèrdua a la pantalla, o seguir les línies d\u2019un equip sense que et pregunti qui ha marcat.',
  statsGuideModelDetail: 'Detall — a qui s\u2019anomena',
  statsGuideModelDetailBody:
    "Amb Estadístiques apagat no s'anomena ningú: una decisió o una aturada es registren sense dir de qui eren. «Equip» afegeix la pregunta «quin equip?» a cada decisió, passes i aturada — sense necessitat de roster. «Jugador» afegeix el roster, així que gols, assistències, pèrdues i lesions poden anomenar una persona, d'un equip o dels dos.",
  statsGuideModelFeatures: 'Funcions — què es registra',
  statsGuideModelFeaturesBody:
    "Pèrdues, qui va marcar, qui va perdre el disc i qui juga cada punt són quatre interruptors independents, oferts només allà on el detall de dalt els pot respondre. Apaga'n un i desapareix tot el que se'n deriva, també a l'informe, que mai no mostra una columna de la qual no té dades.",
  statsGuideModelCost: 'Tria segons el que puguis seguir',
  statsGuideModelCostBody:
    'Cada interruptor costa tocs amb el disc en joc. Pèrdues és un toc per pèrdua. «Preguntar qui ha perdut el disc» afegeix un diàleg a cadascuna, que és molt en un punt ràpid. «Preguntar qui ha marcat» és un botó per gol, que respons quan tinguis un moment. Les línies són un registre per punt, entre punts. El que et saltis sobre la marxa sempre es pot completar després des del registre.',

  statsGuideStep1Title: 'Tria què registra aquest partit',
  statsGuideStep1Body:
    'Tot és a la secció Estadístiques de la pantalla de configuració. Abaixar el detall retira el que ja no pot respondre i ho torna si el tornes a pujar, així que no es perd res per provar-ho.',
  statsGuideStep1Detail: 'Registrar',
  statsGuideStep1DetailBody:
    "L'interruptor d'Estadístiques i després Equip o Jugador — el detall de dalt. Tota la resta de la llista en depèn.",
  statsGuideStep1Team: 'Jugadors de',
  statsGuideStep1TeamBody:
    'Quin roster s\u2019anomena: un equip o tots dos. Seguir un sol equip és el que fa gairebé tothom en un torneig, i és l\u2019únic ajust que permet seguir les línies — dues línies per punt és més del que ningú segueix des de la banda.',
  statsGuideStep1Turnovers: 'Pèrdues',
  statsGuideStep1TurnoversBody:
    "Posa el botó Turn a la pantalla de joc. Amb ell arriben la barra de possessió sota el marcador, les estadístiques en directe entre els rellotges i els botons, i totes les xifres de l'informe derivades de les pèrdues: holds nets, oportunitats de break, breaks nets i el gràfic de possessió.",
  statsGuideStep1TurnPlayers: 'Preguntar qui ha perdut el disc',
  statsGuideStep1TurnPlayersBody:
    'Imbricat sota Pèrdues, i desactivat per defecte. Activat, cada toc a Turn obre un diàleg que pregunta qui ha perdut el disc i qui l\u2019ha forçat. Desactivat, el toc registra la pèrdua i et torna la pantalla — el comptador, la barra de possessió i totes les xifres d\u2019equip continuen funcionant igual.',
  statsGuideStep1Passes: 'Passades',
  statsGuideStep1PassesBody:
    "També imbricat sota Pèrdues, i desactivat per defecte. Afegeix un botó Pass al costat de Turn: un toc per passada completada. Mai pregunta qui l'ha llançada. La insígnia compta la possessió en curs, en el color d'aquell equip, així que torna a començar a cada pèrdua. Si se segueix un sol equip, el botó continua comptant per a qui tingui el disc, així que registrar les passades de l'altre equip és opcional. Si no les registres, l'informe li mostra un guionet; si en registres encara que sigui una, té les mateixes xifres de passades que el teu equip.",
  statsGuideStep1Goals: 'Preguntar qui ha marcat',
  statsGuideStep1GoalsBody:
    "Activat, cada gol deixa un botó «Anotador» sobre els rellotges. Toca'l quan sàpigues qui ha estat — mentrestant l'anunci, el ràtio i el rellotge de pull continuen com sempre. «No ho sé» a les dues preguntes registra el gol sense noms.",
  statsGuideStep1Lines: 'Registrar qui juga cada punt',
  statsGuideStep1LinesBody:
    'Registra la línia que salta al camp a cada punt. També pregunta de quants jugadors és una línia — això ho marca el format, set a herba i cinc a platja — i si cal comprovar el repartiment de gènere: contra el ràtio del partit, contra un repartiment fix, o no comprovar-lo.',

  statsGuideStep2Title: 'Escriu el roster una vegada',
  statsGuideStep2Body:
    'Anomenar jugadors necessita un roster, i val la pena escriure’l una vegada per torneig: es desa amb l\u2019equip, així que el partit següent comença amb ell ja posat. Obre\u2019l des de Roster, sota el nom de cada equip a Equips. També pots afegir jugadors amb el partit en marxa — un dorsal desconegut mai no és un carreró sense sortida.',
  statsGuideStep2Add: 'Dorsal i nom',
  statsGuideStep2AddBody:
    'Qualsevol dels dos per separat és una entrada vàlida, que és el que cal quan des de la banda només veus un dorsal.',
  statsGuideStep2Mark: 'MMP / FMP',
  statsGuideStep2MarkBody:
    "El botó petit de cada fila alterna sense marcar → MMP → FMP. La marca és una dada del jugador, així que es desa la llegeixi o no aquest partit, i viatja amb l'equip desat al següent. Els diàlegs de línia agrupen el roster per ella, i la comprovació del repartiment la compta.",
  statsGuideStep2Import: 'Importar',
  statsGuideStep2ImportBody:
    "Enganxa la llista que ja va enviar l'organització, o tria un fitxer de text pla. Un jugador per línia, en qualsevol forma en què ho escrigui una persona — «12 John Doe», «John Doe #12», només el nom o només el dorsal — amb MMP o FMP al final per marcar-lo. Les línies que no entén les compta i les omet en comptes de rebutjar l'enganxada, i no s'aplica res fins que has llegit la vista prèvia.",
  statsGuideStep2Lines: 'Línies predefinides',
  statsGuideStep2LinesBody:
    'Posa nom a les línies que juga aquest equip — O1, D1, Zona — i seran a un toc durant el partit, i aquí de nou la propera vegada. Una línia predefinida és un grup, no un set, així que no es comprova contra res: deu jugadors és una resposta perfectament vàlida. La comprovació és cosa de la línia que de debò salta al camp.',

  statsGuideTeamsTitle: 'Equips en aquest telèfon',
  statsGuideTeamsBody:
    'Tots els equips desats en aquest telèfon, amb el seu roster i les línies predefinides, són a la pàgina Equips del menú. Obre un equip per canviar-ne el nom, el color, el roster o les línies, o passa la pàgina a Codi per veure tots els equips com a text, en YAML. No es desa res fins que toques Desar, i en desar tots els equips del telèfon se substitueixen pel que mostra la pàgina.',
  statsGuideTeamsRequired: 'Nom i color',
  statsGuideTeamsRequiredBody:
    "Cada equip és el seu nom seguit de dos punts. L'únic que necessita és color, entre cometes.",
  statsGuideTeamsPlayers: 'Jugadors',
  statsGuideTeamsPlayersBody:
    'Opcional. Un per línia començant per "- ", primer el número, després el nom i MMP o FMP si ho saps. En YAML # comença un comentari, així que escriu "- 12 Marc", no "- #12 Marc".',
  statsGuideTeamsLines: 'Línies',
  statsGuideTeamsLinesBody:
    "Opcional. Un nom, dos punts i els jugadors entre claudàtors. N'hi ha prou amb el número o el nom sol quan només un jugador el té.",
  statsGuideTeamsShare: 'Compartir',
  statsGuideTeamsShareBody:
    "Copia el YAML i envia'l als altres anotadors. Al seu telèfon: Equips, Codi, Esborrar, enganxa, Desar. Si alguna cosa no es pot llegir, la pàgina diu quina línia, i no canvia res fins que es corregeix.",
  statsGuideStep3Title: 'Registrar amb el disc en joc',
  statsGuideStep3Body:
    "El que has activat decideix què hi ha en aquesta pantalla. Res d'això toca el marcador, el rellotge ni l'objectiu: escriu al registre i, des d'allà, a l'informe.",
  statsGuideTour1:
    'La barra de possessió: una franja fina entre els panells i els botons, plena del costat de qui té el disc. Només es dibuixa si es registren pèrdues, i només s\u2019encén amb el disc en joc.',
  statsGuideTour2:
    'Les estadístiques en directe, al buit que fa servir el botó ambre quan n\u2019hi ha. Tres pàgines, que es passen amb les fletxes dels costats — vegeu més avall. En un mòbil petit, un botó de golejador o de línia pendent ocupa el seu lloc fins que responguis.',
  statsGuideTour3:
    'El roster i el diàleg de línia són al menú, a dalt a la dreta, al costat de la configuració del partit.',
  statsGuideTour4:
    'Decisió. Amb Estadístiques activat, cada decisió, passes i aturada tècnica pregunta de quin equip era; una lesió pregunta qui s’ha fet mal.',
  statsGuideTour5:
    'Turn: un toc per pèrdua, amb la insígnia comptant-les dins del punt. Mantén premut per desfer l\u2019última. Fixa\u2019t en la insígnia per saber que el toc ha entrat: quan el disc torna a un equip que ja l\u2019ha tingut en aquest punt, la barra de possessió torna a un costat on ja ha estat i res més no es mou a la pantalla.',

  statsGuideTour6:
    "Pass: un toc per passada completada. Mantén premut per desfer l'última. La insígnia compta la possessió que s'està jugant, no el punt sencer, en el color de l'equip que té el disc, així que torna a començar de zero a cada pèrdua. En tocar-lo no es mou res més a la pantalla — no es registra res a l'historial, i la barra de possessió es queda on era, perquè que una passada es completi és justament el que fa que no sigui una pèrdua — així que la insígnia és com saps que ha entrat.",

  statsGuideGoalTitle: 'Qui ha marcat',
  statsGuideGoalBody:
    "Després d'un gol apareix sobre els rellotges un botó «Anotador» amb el nou marcador, i s'hi queda durant el punt següent fins que el responguis. En tocar-lo l'app pregunta dues coses, d'una en una: qui l'ha llançat i qui l'ha agafat — l'ordre en què ho sol explicar la banda. Cada resposta és un toc i passa sola a la següent. Només hi surten els jugadors registrats al punt que acaba d'acabar; qui va sortir per un canvi queda fora, perquè no el podia marcar. «No ho sé» en qualsevol dels dos passos registra igualment el gol, sense atribuir. El botó de dalt a la dreta del diàleg ordena els jugadors per dorsal o per nom.",
  statsGuideGoalCallahan:
    "Callahan és al costat de «No ho sé» al primer pas: per reglament un Callahan no té assistència, i l'informe el compta així en comptes de com una assistència que ningú no ha apuntat.",

  statsGuideTurnTitle: 'Qui ha perdut el disc',
  statsGuideTurnBody:
    'Amb «Preguntar qui ha perdut el disc» activat, cada toc a Turn fa dues preguntes independents: qui ha perdut el disc — caiguda, mala passada, stall — i qui l\u2019ha forçat, amb un bloqueig o una marca que ha exhaurit el compte. Qualsevol pot quedar en blanc; una D neta i una caiguda sense pressió són respostes d\u2019un sol costat. Desar sense triar ningú registra la pèrdua igualment.',
  statsGuideTurnWho:
    "La defensa es compta a l'altre roster, i per això una sola entrada de pèrdua alimenta les dues meitats de la vista Possessió de l'informe.",

  statsGuideLineTitle: 'Qui és al camp',
  statsGuideLineBody:
    'Entre punts apareix un avís sobre els rellotges, i el mateix diàleg és darrere del botó Roster. Tria la línia, o carrega\u2019n una de predefinida, i desa. Res no s\u2019arrossega d\u2019un gol al següent: la línia canvia gairebé cada punt, així que deixar l\u2019anterior en vigor acabaria atribuint el punt al set equivocat.',
  statsGuideLineCheck:
    "La mida i el repartiment es comproven, i la comprovació mai no rebutja: una línia fora de norma avisa en ambre i es desa al segon toc. Fora del joc professional un equip no sempre pot treure el ràtio, així que l'avís és una nota, no un veto. Els jugadors sense marca es compten però mai no són un error: tres sense marcar de set fan el repartiment desconegut, no incorrecte.",
  statsGuideLineModes:
    'El diàleg guarda dos esborranys alhora, aquest punt i el següent, i aplica el que hagis tocat. Registrar la línia següent mentre el punt en curs encara és viu és la manera de no quedar-te enrere quan els punts s\u2019allarguen.',
  statsGuideLineSheet:
    'La fila de cada jugador mostra el que ajuda a triar la línia següent: Pts són els punts jugats; la tira són els últims sis punts, el més recent a la dreta, una barra ambre per punt jugat (més alta si el punt va ser més llarg) i un punt gris per cada punt a la banqueta; Hold són els punts d\u2019atac guanyats sobre els jugats, i Brk els breaks sobre els punts de defensa jugats. Es ressalta el que importa per al punt que s\u2019està triant. TO i D (pèrdues comeses i forçades) apareixen quan s\u2019atribueixen pèrdues a jugadors. Una línia predefinida mostra el seu balanç, punts guanyats sobre jugats, al seu botó. El botó d\u2019ordre de la cantonada alterna dorsal, nom i Descans, que posa primer qui porta més punts sense jugar.',
  statsGuideLineSub:
    'Una lesió pregunta qui canvia, perquè és l\u2019única aturada que canvia una línia a mitja jugada de manera habitual — també per a l\u2019altre equip, a qui WFDF concedeix un canvi propi. Les dues meitats d\u2019un canvi es queden al punt: qui va ser substituït va jugar aquell punt i continua comptant a totes les xifres.',
  statsGuideLineName:
    'Desa una selecció amb un nom i es converteix en línia predefinida. Retallar una línia carregada manté el seu nom; ficar-hi algú que mai no hi va ser el treu, perquè aquell set no va sortir d\u2019aquella línia.',
  statsGuideLineNarrow:
    'Una línia registrada és a més el que ofereixen els selectors: anotador, assistència, pèrdua i lesió es limiten a qui era al camp. Sense línia registrada tornen al roster sencer, així que saltar-se una línia mai no et deixa sense poder atribuir res.',

  statsGuideFixTitle: 'Res no ha de sortir bé a la primera',
  statsGuideFixBody:
    "El registre llista totes les entrades en ordre, i el llapis d'una fila reobre la seva atribució: qui ha marcat, qui ha assistit, qui ha perdut el disc, quin equip ha demanat la decisió. Les correccions no depenen del que el partit es va configurar per preguntar: atribueix una pèrdua en un partit que mai no ho va preguntar i l'informe se n'adona i hi afegeix la columna. Només corregeix el registre: el marcador, el rellotge i la possessió es queden exactament com són.",

  statsGuideStep4Title: 'Les estadístiques durant el partit',
  statsGuideStep4Body:
    'Són entre els rellotges i els botons mentre el disc és en joc, i cedeixen el buit tan bon punt alguna cosa més urgent el necessita — el botó ambre d\u2019avanç, o una decisió pendent de resoldre — així que mai no poden moure els panells del marcador. Només en vertical: en horitzontal no hi ha altura per gastar. Sense pèrdues hi ha una sola pàgina de holds i breaks; amb elles, tres.',
  statsGuidePage1: 'Xifres d\u2019equip',
  statsGuidePage1Body:
    "Una fila per equip, en el seu color, en el mateix ordre que els panells. Holds, Breaks, Oportunitats de break i Pèrdues — les mateixes quatre amb què obre l'informe, definides més avall. Amb les passades activades s'hi suma una cinquena columna, i un equip que el partit no segueix hi mostra un guionet en lloc d'un zero.",
  statsGuidePage2: 'Possessió per punt',
  statsGuidePage2Body:
    "Una columna per punt, amb la part de possessió de l'equip de dalt per sobre de la línia i la de l'altre per sota. Aquí totes les columnes tenen la mateixa alçada, així que es llegeix com un repartiment pur; l'informe dibuixa el mateix gràfic però dona a cada columna una alçada segons el que va durar el punt. Es desplaça.",
  statsGuidePage3: 'Ritme d\u2019aquest punt',
  statsGuidePage3Body:
    'Quant fa que dura el punt actual \u2014 el punt sencer, amb el joc aturat inclòs \u2014 comparat amb la mitjana dels ja jugats en aquesta mateixa lectura. La barra s\u2019omple del color de qui té el disc, la marca és aquesta mitjana, i apareix una osca per cada pèrdua al moment del punt en què va passar.',

  statsGuidePossessionClock: 'El rellotge al costat del rellotge del partit',
  statsGuidePossessionClockBody:
    'Mentre el disc \u00e9s en joc mostra quant fa que el t\u00e9 l\u2019equip que el porta en aquest punt, amb el nom d\u2019aquell equip. Una p\u00e8rdua li passa el rellotge a l\u2019altre equip, que continua des del temps que ja portava acumulat, i s\u2019atura quan s\u2019atura el joc. Toca la caixa per llegir el punt sencer, i torna-la a tocar per tornar enrere.',

  statsGuideStep5Title: 'L\u2019informe — xifres d\u2019equip',
  statsGuideStep5Body:
    'La taula sota el marcador final, una columna per equip: holds, breaks, pèrdues, passades i temps morts, cadascun seguit de les files petites que el detallen. Holds i breaks es llegeixen com a aconseguits sobre possibles, amb el percentatge al costat. Gairebé tot necessita que s\u2019hagin registrat pèrdues: sense elles la taula són els holds, el nombre de breaks i els temps morts.',
  statsGuideStatHold: 'Holds',
  statsGuideStatHoldBody:
    'Punts guanyats rebent el servei, sobre els punts que va rebre l\u2019equip, amb el percentatge al costat: 6/8 i 75% són sis holds de vuit.',
  statsGuideStatCleanHold: 'Holds nets',
  statsGuideStatCleanHoldBody:
    'La fila petita sota Holds: dels holds, aquells en què el disc no va canviar de mans ni una vegada — cap pèrdua de ningú, del servei a la zona de gol.',
  statsGuideStatTurnovers: 'Pèrdues',
  statsGuideStatTurnoversBody:
    'Les pròpies d\u2019aquest equip, en tot el partit, descomptant el que s\u2019hagi desfet.',
  statsGuideStatPossessionsScored: 'Possessions amb gol',
  statsGuideStatPossessionsScoredBody:
    'Quantes possessions de l\u2019equip van acabar en gol, de totes les vegades que va tenir el disc, amb el percentatge al costat. Un punt que ningú no va perdre és una possessió i un gol.',
  statsGuideStatPasses: 'Passades',
  statsGuideStatPassesBody:
    "Totes les passades registrades, en tot el partit, descomptant el que s'hagi desfet. Si se segueix un sol equip, l'altre mostra un guionet fins que se li registra alguna passada — ningú comptava les seves passades, que no és el mateix que no haver-ne fet cap.",
  statsGuideStatPassesAvg: 'Per possessió',
  statsGuideStatPassesAvgBody:
    'La fila petita sota Passades: les passades dividides per les vegades que aquell equip va tenir el disc. Un punt que ningú no va perdre és una sola possessió, així que un punt net fa la mitjana sobre el punt sencer. Amb guionet per a un equip les passades del qual ningú comptava.',
  statsGuideStatBreaks: 'Breaks',
  statsGuideStatBreaksBody:
    'Punts guanyats servint, sobre les oportunitats de break de l\u2019equip \u2014 les vegades que va recuperar el disc en defensa \u2014, amb el percentatge al costat. Sense pèrdues registrades no hi ha oportunitats per comptar, així que la fila és només el nombre de breaks.',
  statsGuideStatCleanBreaks: 'Breaks nets',
  statsGuideStatCleanBreaksBody:
    'La fila petita sota Breaks: dels breaks, els convertits a la primera pèrdua i sense tornar-ne cap — exactament una pèrdua en tot el punt.',
  statsGuideStatTimeouts: 'Temps morts',
  statsGuideStatTimeoutsBody:
    'Les dues parts sumades. Una pausa d\u2019hidratació no en costa cap, així que mai no apareix aquí.',

  statsGuidePointsTitle: 'Punt a punt',
  statsGuidePointsBody:
    'Cada punt del partit, en ordre. La seva capçalera porta el marcador després del punt, si va ser hold o break (el cercle és l\u2019equip que va marcar) i el que va durar — amb el temps en què el disc va estar realment en joc al costat quan un temps mort, una decisió o una interrupció el van aturar. A sota, el punt com una pista: un segment per possessió del color de l\u2019equip que tenia el disc, tan llarg com el temps en joc que el va tenir, amb el temps a sobre i les passades completades a sota quan es comptaven. Un buit entre segments és una pèrdua i el disc al final és el gol, així que una pista partida en molts trossos és un punt mogut, i totes les pistes fan servir la mateixa escala perquè els punts llargs es vegin llargs. Toca un punt per llegir-lo en ordre: el que va passar abans del pull, el pull, cada pèrdua amb qui va perdre el disc i qui va fer la D, les decisions i interrupcions, i el gol. Amb línies predefinides, la taula de dalt diu com li va anar a cada línia: punts en O mantinguts i punts en D convertits en break.',

  statsGuideStep6Title: 'L\u2019informe — estadístiques de jugador',
  statsGuideStep6Body:
    'Una fila per jugador que hagi fet alguna cosa: marcar, assistir, saltar al camp o perdre el disc. Les columnes són tres vistes darrere de pastilles en comptes d\u2019una taula massa ampla per a un mòbil, i una vista només s\u2019ofereix quan aquest partit en té dades — si només hi ha Anotació, les pastilles ni apareixen.',
  statsGuideViewScoring: 'Anotació',
  statsGuideViewScoringBody:
    'Assistències, Gols, Total. Disponible en qualsevol partit amb roster, estigui la resta activada o no.',
  statsGuideViewPlaying: 'Joc — necessita seguiment de línies',
  statsGuideViewPlayingBody:
    'Punts jugats, quants en atac (O) i en defensa (D), i quants d\u2019aquests punts va guanyar i perdre el seu equip. Aquesta és la taula de «qui era als punts bons», i per a què serveix el seguiment de línies.',
  statsGuideViewPossession: 'Possessió — necessita atribuir pèrdues',
  statsGuideViewPossessionBody:
    'Turns — pèrdues en què aquest jugador va perdre el disc — i D, les pèrdues que va forçar. No pregunta res sobre línies, així que un partit que no les va seguir mai té igualment aquesta vista; i com que una mateixa entrada compta un turn en un roster i una D a l\u2019altre, les dues columnes són els mateixos successos llegits en direccions oposades.',
  statsGuideUnassigned: '«Sense registrar»',
  statsGuideUnassignedBody:
    'La fila atenuada sota cada equip: els gols sense anotador, els gols sense assistència i els punts sense línia registrada. Anomenar jugadors sempre és opcional, així que sense aquesta fila les columnes deixarien de sumar el marcador sense dir-ho. Les seves cel\u00b7les són guionets allà on la xifra seria d\u2019un jugador, perquè la fila no representa ningú en concret, i no apareix a la vista Possessió: una pèrdua sense ningú atribuït no és el turn de ningú ni la D de ningú.',
  statsGuideFilter: 'El filtre d\u2019equip',
  statsGuideFilterBody:
    'Apareix només quan se segueixen els dos rosters. Com que el seguiment de línies segueix un sol equip, la vista Joc i el filtre mai no coincideixen a la pantalla.',

  statsGuideStep7Title: 'Endur-te els números',
  statsGuideShare: 'Compartir',
  statsGuideShareBody:
    "Quan el partit ha acabat, Compartir envia un enllaç a aquest informe per qualsevol app del telèfon, amb el resultat, el camp i l'hora d'inici. Qui l'obre veu l'informe, sense poder-lo modificar. Compartir el mateix partit una altra vegada envia el mateix enllaç. Si corregeixes el partit després, l'enllaç s'actualitza tan bon punt tornes a l'informe. On el dispositiu no té menú de compartir (un ordinador, per exemple), el botó és Copiar enllaç: el mateix text i enllaç, copiats. Tots dos necessiten connexió a internet.",
  statsGuideCopy: 'Copiar text',
  statsGuideCopyBody:
    "L'arxiu: tot en text pla per a un full de càlcul o un correu, amb les columnes de totes les vistes disponibles en una línia per jugador i les línies predefinides en què va aparèixer cadascú.",
  statsGuideFullLog: 'Logs',
  statsGuideFullLogBody:
    'Punt a punt explica cada punt en ordre. Els logs són cada entrada tal com es va anotar, correccions incloses, a un toc darrere de «Logs», amb el seu propi botó de copiar.',
  statsGuideHistory: 'Historial de partits',
  statsGuideHistoryBody:
    "Un partit s'arxiva sol quan acaba —en anotar-se el seu últim punt o en acabar-lo des del menú—, i obrir-lo des de l'Historial et dóna aquest mateix informe, exactament com era aquell dia: es desa el partit sencer, no un resum. Se'n conserven els últims 50, en aquest dispositiu.",

  statsGuideCheatTitle: 'Què compta cada xifra',
  statsGuideDefHold: 'Hold',
  statsGuideDefHoldDo: 'Punt guanyat per l\u2019equip que rebia el servei',
  statsGuideDefBreak: 'Break',
  statsGuideDefBreakDo: 'Punt guanyat per l\u2019equip que servia',
  statsGuideDefCleanHold: 'Hold net',
  statsGuideDefCleanHoldDo: 'Hold sense cap pèrdua de ningú',
  statsGuideDefCleanBreak: 'Break net',
  statsGuideDefCleanBreakDo: 'Break convertit a la primera pèrdua, sense tornar-la',
  statsGuideDefBreakCh: 'Oportunitat de break',
  statsGuideDefBreakChDo:
    'Cada vegada que aquest equip va recuperar el disc en un punt en què servia',
  statsGuideDefTurn: 'Turns',
  statsGuideDefTurnDo: 'Pèrdues atribuïdes al jugador que va perdre el disc',
  statsGuideDefPasses: 'Passades',
  statsGuideDefPassesDo: 'Passades registrades per a aquest equip, en tot el partit',
  statsGuideDefPassesAvg: 'Per possessió',
  statsGuideDefPassesAvgDo: 'Passades dividides per les vegades que aquell equip va tenir el disc',
  statsGuideDefPossessionsScored: 'Possessions amb gol',
  statsGuideDefPossessionsScoredDo:
    'Gols dividits per les vegades que aquell equip va tenir el disc',
  statsGuideDefD: 'D (Possessió)',
  statsGuideDefDDo:
    'Pèrdues que va forçar aquest jugador — blocatges, i marques que van exhaurir el compte',
  statsGuideDefOD: 'O / D (Joc)',
  statsGuideDefODDo: 'Punts jugats rebent el servei / servint',

  statsGuideFigSetupAlt: 'La secció Estadístiques de la pantalla de configuració, amb tot activat',
  statsGuideFigRosterAlt:
    'El roster d\u2019un equip a la pantalla de configuració, amb jugadors i línies predefinides',
  statsGuideFigDashboardAlt:
    'La pantalla de joc a mitja jugada, amb la barra de possessió i les estadístiques en directe',
  statsGuideFigGoalAlt: 'El diàleg que pregunta qui ha llançat el gol',
  statsGuideFigTurnoverAlt:
    'El diàleg que pregunta qui ha perdut el disc i qui ha forçat la pèrdua',
  statsGuideFigLineAlt: 'El diàleg de línia, amb el roster agrupat per marca',
  statsGuideFigLiveTeamAlt: 'Les estadístiques en directe mostrant les xifres d\u2019equip',
  statsGuideFigLivePossessionAlt: 'Les estadístiques en directe mostrant la possessió per punt',
  statsGuideFigLivePaceAlt: 'Les estadístiques en directe mostrant el ritme del punt actual',
  statsGuideFigReportTeamAlt: 'La taula de xifres d\u2019equip de l\u2019informe',
  statsGuideFigReportPointsAlt: 'La llista punt a punt de l\u2019informe, amb un punt obert',
  statsGuideFigReportPlayersAlt:
    'La taula d\u2019estadístiques de jugador de l\u2019informe, en la vista Joc',

  guideFigSetupAlt:
    'La part de dalt de la pantalla de configuració: plantilla, divisió i noms dels equips',
  guideFigTossAlt: 'La secció del sorteig de la pantalla de configuració',
  guideFigGameAlt: 'El panell entre punt i punt, esperant el pull',
  guideFigScoreAlt: 'El panell amb el disc en joc',
  guideFigRecordAlt: 'El diàleg de calls',
  guideFigRulesAlt:
    'Les seccions de condicions de victòria, half i temps morts de la pantalla de configuració',
  guideFigReportAlt: "La pantalla de l'informe final",
  teamsTitle: 'Equips',
  teamsViewLabel: 'Vista',
  teamsViewVisual: 'Visual',
  teamsViewYaml: 'Codi',
  teamsSavedTitle: 'Equips desats',
  teamsNewTeam: 'Nou equip',
  teamsAddTeam: 'Afegeix equip',
  teamsEmpty:
    'Encara no hi ha equips desats. Afegeix-ne un aquí o comença un partit: els dos equips es desen en començar.',
  teamsPlayerCount: '{n} jugadors',
  teamsPlayerCountOne: '1 jugador',
  teamsLineCount: '{n} línies',
  teamsLineCountOne: '1 línia',
  teamsNameRequired: "Posa nom a l'equip",
  teamsNameTaken: 'Ja hi ha un altre equip amb aquest nom',
  teamsRemoveTeam: "Esborra l'equip",
  teamsRemoveHint: "L'equip s'esborra d'aquest telèfon en desar.",
  teamsDiscard: 'Descarta',
  teamsSaveFailed: "No s'ha pogut desar en aquest telèfon. Comprova que li queda espai.",
  teamsConfirmSaveTitle: 'Desar els equips?',
  teamsConfirmSave:
    "En desar s'esborren aquests equips d'aquest telèfon: {teams}. No es pot desfer.",
  teamsConfirmLeaveTitle: 'Sortir sense desar?',
  teamsConfirmLeave: "Els canvis als equips no s'han desat.",
  teamsYamlLabel: 'Equips en YAML',
  teamsYamlClear: 'Esborrar',
  teamsYamlPlaceholder:
    'RAVENS:\n  color: "#1f6feb"\n  players:\n    - 7 Ada FMP\n    - 12 Marc MMP',
  teamsYamlHelp:
    "Tots els equips d'aquest telèfon, en YAML. Només el nom i color són obligatoris. Els jugadors van un per línia, amb el número primer (- 12 Marc MMP); les línies anomenen els seus jugadors igual. Copia-ho per compartir els equips, o esborra-ho i enganxa els que t'hagin enviat, i desa.",
  teamsYamlLoadFailed:
    "No s'ha pogut carregar l'editor de codi. Connecta't a internet un cop i torna-ho a provar.",
  teamsYamlFixToSwitch: 'Corregeix això, o descarta els canvis, per tornar a la llista.',
  teamsYamlLine: 'Línia {n}:',
  teamsYamlErrSyntax: 'No es pot llegir com a YAML. Revisa el sagnat i els dos punts.',
  teamsYamlErrRoot: 'Escriu cada equip com el seu nom seguit de dos punts, amb el color a sota.',
  teamsYamlErrTeamName: 'Hi ha un equip sense nom.',
  teamsYamlErrDuplicateTeam: '{team} apareix dues vegades.',
  teamsYamlErrTeamShape: '{team} necessita color, players i lines sagnats a sota.',
  teamsYamlErrUnknownKey: '{team} té "{key}", que no és color, players ni lines.',
  teamsYamlErrColorMissing: '{team} necessita un color, entre cometes: color: "#1f6feb"',
  teamsYamlErrColor: 'El color "{value}" de {team} no és un color com "#1f6feb".',
  teamsYamlErrPlayers:
    'Els players de {team} han de ser una llista, un per línia començant per "- ".',
  teamsYamlErrPlayer: '{team}: "{value}" no es pot llegir com a jugador.',
  teamsYamlErrPlayerEmpty:
    '{team} té un jugador buit. En YAML # comença un comentari, així que escriu el número primer: - 12 Marc',
  teamsYamlErrDuplicatePlayer: '{team} té {player} dues vegades.',
  teamsYamlErrLines: 'Les lines de {team} han de ser noms seguits de dos punts.',
  teamsYamlErrLineName: '{team} té una línia sense nom.',
  teamsYamlErrDuplicateLine: '{team} té dues línies anomenades {line}.',
  teamsYamlErrLine: 'La línia {line} de {team} ha de ser una llista de jugadors: [7 Ada, 12 Marc]',
  teamsYamlErrLinePlayer: 'La línia {line} de {team} anomena {player}, que no és al roster.',
  teamsYamlErrLineAmbiguous:
    'La línia {line} de {team} anomena {player}, que encaixa amb més d’un jugador. Escriu el número i el nom.',

  // The organizers' page (/organize), hidden until tournament mode is ready.
  organizeTitle: 'Organitzar un torneig',
  organizeLoading: 'Comprovant la teva sessió…',
  organizeUnreachable:
    "No s'ha pogut contactar amb el servidor. Comprova la connexió i torna-ho a provar.",
  organizeNotSetUp: "En aquest servidor no està configurat l'inici de sessió.",
  organizeIntro: 'Inicia la sessió per organitzar tornejos. Per anotar partits no cal cap compte.',
  organizeGoogle: 'Continuar amb Google',
  organizeEmail: 'Correu electrònic',
  organizeSendCode: "Envia'm un codi",
  organizeCodeSent:
    'Prem el botó del correu enviat a {email} i escriu aquí el codi que mostra. Si no arriba, mira a la carpeta de correu brossa.',
  organizeCode: 'Codi',
  organizeCodeHint: 'Els 6 dígits que mostra el botó del correu',
  signInCodeLoading: 'Buscant el teu codi…',
  signInCodeTitle: 'El teu codi per iniciar la sessió',
  signInCodeText: 'Escriu-lo on has demanat iniciar la sessió com a {email}.',
  signInCodeCopy: 'Copiar el codi',
  signInCodeHere: 'Iniciar la sessió aquí',
  signInCodeGone:
    "Aquest codi ja no funciona: s'ha fet servir, ha caducat o se'n va enviar un altre després.",
  signInCodeAgain: 'Demanar un altre codi',
  organizeEnter: 'Inicia la sessió',
  organizeResend: "Envia'n un altre",
  organizeCodeResent: "Un altre codi està en camí. L'anterior ja no funciona.",
  organizeWrongCode: "El codi no és correcte o ha caducat. Revisa'l o demana'n un altre.",
  organizeSpentCode: "Massa errors amb aquest codi. Demana'n un altre.",
  organizeOtherEmail: 'Fer servir un altre correu',
  organizeFailed: "No s'ha pogut iniciar la sessió. Torna-ho a provar.",
  organizeTooMany: 'Massa intents. Espera una estona i torna-ho a provar.',
  organizeError: 'No ha funcionat. Comprova la connexió i torna-ho a provar.',
  organizeSignedIn: 'Sessió iniciada com a {email}',
  organizeSignOut: 'Tancar la sessió',
  organizeExpired: 'La teva sessió ha caducat. Torna a iniciar-la.',
  accountDelete: 'Eliminar el meu compte',
  accountDeleteTitle: 'Eliminar el teu compte?',
  accountDeleteGoes:
    "S'eliminarà {email} del servidor, amb el teu nom, les teves dades de Google si el vas fer servir, les teves sessions a tots els dispositius i les invitacions que no hagis acceptat. No es pot desfer.",
  accountDeleteStays:
    "Els tornejos que organitzes amb altres persones continuen sense tu. Els partits locals, els equips desats i els enllaços d'anotador es queden com estan.",
  accountDeleteButton: 'Eliminar compte',
  accountBlockedTitle: 'Encara no es pot eliminar',
  accountBlocked:
    'Ningú més organitza els tornejos de sota. En cadascun, convida una altra persona i espera que accepti, o elimina el torneig. Després podràs eliminar el teu compte.',
  accountDeleted: "El teu compte s'ha eliminat.",
  tournamentsTitle: 'Els meus tornejos',
  tournamentsNew: 'Nou',
  tournamentNewTitle: 'Nou torneig',
  tournamentsLoading: 'Carregant els teus tornejos…',
  tournamentsEmpty: 'Encara no hi ha tornejos. Crea el primer amb «Nou».',
  tournamentTitle: 'Torneig',
  tournamentLoading: 'Carregant el torneig…',
  tournamentNotFound: "Aquest torneig no existeix, o no l'organitzes tu.",
  tournamentDetails: 'Dades',
  tournamentEdit: 'Editar',
  tournamentEditTitle: 'Editar les dades',
  tournamentDelete: 'Eliminar torneig',
  tournamentDeleteTitle: 'Eliminar aquest torneig?',
  tournamentDeleteConfirm:
    'Eliminar "{name}", amb les seves divisions, equips i enllaços? No es pot desfer.',
  tournamentHasGames:
    '"{name}" té partits ja començats, així que no es pot eliminar. Elimina\'ls abans, a Partits.',
  tournamentCreate: 'Crear',
  tournamentName: 'Nom',
  tournamentStartsOn: 'Primer dia',
  tournamentEndsOn: 'Últim dia',
  tournamentEndsBeforeStart: "L'últim dia no pot ser anterior al primer.",
  tournamentDates: 'Dates',
  tournamentVenue: 'Lloc',
  tournamentVenueOptional: 'Lloc (opcional)',
  tournamentPreparation: 'En preparació',
  tournamentInProgress: 'En curs',
  tournamentFinished: 'Acabat',
  divisionsTitle: 'Divisions',
  divisionsAdd: 'Afegir',
  divisionsLoading: 'Carregant les divisions…',
  divisionsEmpty:
    'Encara no hi ha divisions. Cadascuna té les seves pròpies regles de joc. Crea la primera amb “Afegir”.',
  divisionNewTitle: 'Nova divisió',
  divisionEditTitle: 'Editar la divisió',
  divisionName: 'Nom',
  divisionCategory: 'Categoria',
  divisionCreate: 'Crear',
  divisionEdit: 'Editar {name}',
  divisionRemove: 'Eliminar {name}',
  divisionRemoveTitle: 'Eliminar aquesta divisió?',
  divisionRemoveConfirm: 'Eliminar "{name}", amb les seves regles i equips? No es pot desfer.',
  divisionHasGames: '"{name}" té partits, així que no es pot eliminar.',
  divisionRemoveButton: 'Eliminar la divisió',
  divisionPerSide: '{n} per equip',
  divisionWaterOn: 'Amb pauses d’hidratació',
  divisionWaterOff: 'Sense pauses d’hidratació',
  divisionStatsHint:
    'El que registren tots els partits d’aquesta divisió. L’anotador no ho pot canviar. Els noms surten del roster de cada equip.',
  divisionPassesHint:
    'Afegeix un botó Pass al costat de Turn: un toc per passada completada i mantenir premut per treure l’última.',
  divisionStatGoals: 'Gols i assistències',
  divisionStatTurnoverPlayers: 'Qui la perd i qui defensa',
  divisionScoreOnly: 'només el marcador',
  divisionFix: 'Revisa {section} per desar',
  divisionGone: 'Aquesta divisió s’ha eliminat.',
  invitationsTitle: 'Invitacions',
  invitationsAccept: 'Acceptar',
  organizersTitle: 'Organitzadors',
  organizersLoading: 'Carregant els organitzadors…',
  organizersInvite: 'Convidar',
  organizersYou: 'Tu',
  organizersPending: 'Convidat',
  organizersInviteTitle: 'Convidar a organitzar',
  organizersInviteIntro:
    'Podrà fer el mateix que tu quan iniciï la sessió amb aquest correu i accepti.',
  organizersSend: 'Enviar',
  organizersSent: 'Invitació enviada a {email}.',
  organizersNotSent:
    "{email} té la invitació, però no s'ha pogut enviar el correu. Demana-li que iniciï la sessió amb aquesta adreça.",
  organizersBadEmail: "Revisa l'adreça de correu.",
  organizersAlready: 'Aquesta persona ja organitza el torneig.',
  organizersTooMany: 'Massa invitacions. Torna-ho a provar d’aquí a una hora.',
  organizersCancel: 'Cancel·lar la invitació a {email}',
  organizersRemove: 'Treure {email}',
  organizersRemoveTitle: 'Treure l’organitzador?',
  organizersRemoveConfirm: '{email} ja no podrà veure ni canviar aquest torneig.',
  organizersRemoveButton: 'Treure',
  teamsLoading: 'Carregant els equips…',
  teamNewTitle: 'Nou equip',
  teamEditTitle: 'Editar l’equip',
  teamCreate: 'Crear',
  teamRosterHint: 'Opcional. El pots afegir o canviar més endavant.',
  teamRemoveTitle: 'Esborrar aquest equip?',
  teamRemoveConfirm: 'Esborrar "{name}" i el seu roster? No es pot desfer.',
  teamGone: 'Aquest equip s’ha eliminat.',
  gamesTitle: 'Partits',
  gamesIntro: 'Marcadors en directe i resultats de tots els partits.',
  gamesLoading: 'Carregant els partits…',
  gamesEmpty:
    'Encara no hi ha partits. Apareixeran aquí quan els anotadors els comencin, o quan els preparis.',
  publicGamesEmpty: 'Encara no hi ha partits. Apareixeran aquí quan comencin.',
  gameNotStarted: 'Sense començar',
  gameInProgress: 'En curs',
  gameFinished: 'Acabat',
  gameNoTeams: 'Encara no hi ha res registrat',
  gameUnreadable:
    'Una part d’aquest partit no es pot llegir, així que pot anar més avançat del que es veu aquí.',
  gameScorekeeper: "L'ha començat: {name}",
  gameDelete: 'Eliminar {match}',
  gameDeleteConfirm: 'Eliminar {match}, amb el seu informe? No es pot desfer.',
  gameDeleteConfirmNoTeams: 'Eliminar aquest partit? Encara no té res a mostrar. No es pot desfer.',
  liveLost: 'S’ha perdut la connexió. Tornant-ho a provar…',
  followWaiting: 'Carregant el partit. Si encara no ha començat, apareixerà aquí tot sol.',
  btnWatchStream: 'Veure retransmissió',
  gameWatchStream: 'Veure retransmissió de {match}',
  streamTitle: 'Enllaç de retransmissió',
  streamLink: 'Enllaç',
  gameStreamEdit: 'Enllaç de retransmissió de {match}',
  streamHint: 'La pàgina pública mostra un botó per veure el partit. Deixa’l buit per treure’l.',
  streamInvalid: 'Enganxa l’adreça sencera, començant per https://',
  // A game being played, as whoever watches it sees it (LiveGameScreen).
  liveTitle: 'En directe',
  liveTabs: 'Què es mostra',
  liveTabPoints: 'Punts',
  liveTabPlayers: 'Jugadors',
  livePointsEmpty: 'Cada punt apareixerà aquí a mesura que es jugui.',
  liveFlow: 'Qui ha marcat cada punt',
  livePossession: '{team} en possessió',
  liveInPlay: 'Disc en joc',
  livePull: 'Pull de {a} per a {b}',
  liveStartsAt: 'Comença el {time}',
  livePaused: 'Partit en pausa',
  liveSpirit: 'Aturada SOTG',
  liveTechnical: 'Aturada tècnica',
  followDeleted: 'Aquest partit s’ha eliminat.',
  followNotFound: 'Aquest partit no existeix. Potser s’ha eliminat.',
  followNewerVersion:
    'Aquest partit continua en una versió més nova de l’app. Tanca i torna a obrir l’app per veure la resta.',
  followCannotShow:
    'Aquest partit no es pot mostrar en aquesta versió de l’app. Tanca i torna a obrir l’app per actualitzar-la.',
  // The links organizers give out, and the page a scorekeeper link opens.
  shareTitle: 'Compartir',
  shareIntro: 'Enllaços per a anotadors i públic.',
  shareLoading: 'Carregant els enllaços…',
  sharePublic: 'Enllaç públic',
  sharePublicHint:
    'Qui el tingui pot seguir els partits. No canvia mai i continua funcionant després del torneig.',
  shareScorekeepers: 'Enllaços d’anotador',
  shareScorekeepersHint: 'Dona l’enllaç de cada divisió als seus anotadors. No els cal compte.',
  shareNoDivisions: 'Encara no hi ha divisions. Afegeix-ne una al torneig per crear el seu enllaç.',
  shareCreate: 'Crear l’enllaç',
  shareQr: 'Codi QR',
  shareRenew: 'Enllaç nou',
  shareRevoke: 'Anul·lar',
  shareRenewTitle: 'Crear un enllaç nou?',
  shareRenewConfirm:
    'L’enllaç actual de "{name}" deixarà de funcionar i els seus anotadors necessitaran el nou.',
  shareRevokeTitle: 'Anul·lar l’enllaç?',
  shareRevokeConfirm: 'L’enllaç actual de "{name}" deixarà de funcionar.',
  shareHidden:
    'Aquest enllaç funciona, però no es pot tornar a mostrar. Crea’n un de nou per compartir-lo.',
  syncLive: 'En directe',
  syncOffline: 'Sense connexió · {n} per enviar',
  syncStopped: '{n} sense enviar · {reason}',
  unsentShow: '{n} sense enviar · Veure',
  stopControl: 'En un altre mòbil',
  stopRemoved: 'Partit esborrat',
  stopRevoked: 'Enllaç revocat',
  stopNoLink: 'Enllaç no vàlid',
  stopRefused: 'Rebutjat',
  unsentTitle: 'Sense enviar',
  unsentScore: 'Marcador en aquest mòbil',
  unsentControl:
    'Un altre mòbil ha pres el control d’aquest partit, així que aquestes accions no s’enviaran: passa-les a qui l’estigui anotant. Recuperar el control permet tornar a anotar en aquest mòbil, però no les envia.',
  unsentRevoked:
    'Aquest enllaç d’anotador s’ha revocat. Demana el nou a l’organització i obre’l en aquest mòbil per enviar aquestes accions.',
  unsentNoLink:
    'Aquest enllaç d’anotador ja no existeix, i pot ser que el partit s’hagi esborrat. Passa aquestes accions a l’organització.',
  unsentRemoved:
    'L’organització ha esborrat aquest partit, així que aquestes accions no es poden enviar. Passa-les a l’organització.',
  unsentRefused:
    'El nostre servidor no ha acceptat aquestes accions. Passa-les a l’organització. L’app ho tornarà a provar quan la tornis a obrir.',
  unsentPull: 'Pull llançat',
  unsentPass: 'Passada',
  unsentUndoPass: 'Passada desfeta',
  unsentUndoTurnover: 'Turnover desfet',
  unsentUndoGoal: 'Gol desfet',
  unsentGoalPlayers: 'Jugadors del gol',
  unsentLogEdited: 'Registre corregit',
  unsentLogDeleted: 'Registre esborrat',
  unsentGameInfo: 'Dades del partit canviades',
  unsentRoster: 'Roster canviat',
  unsentLine: 'Línia canviada',
  joinTitle: 'Anotador',
  joinLoading: 'Comprovant l’enllaç…',
  joinName: 'El teu nom',
  joinNameHint: 'Només el veuen els organitzadors.',
  joinChooseTeam: 'Tria un equip',
  joinPublic: 'Qualsevol amb l’enllaç del torneig pot seguir aquest partit en directe.',
  joinFewTeams: 'Aquesta divisió necessita dos equips. Demana als organitzadors que els afegeixin.',
  joinNeedName: 'Escriu el teu nom',
  joinNeedTeams: 'Tria els dos equips',
  joinStarting: 'Començant…',
  joinOffline: 'No s’ha pogut contactar amb el servidor. Per començar un partit cal connexió.',
  joinChanged:
    'Els organitzadors acaben de canviar la divisió. Revisa el que has triat i torna a començar.',
  joinFailed: 'No s’ha pogut començar el partit. Recarrega la pàgina i torna-ho a provar.',
  joinInProgress: 'Partit en curs',
  joinTeamRemoved:
    'S’ha eliminat un dels equips d’aquest partit. Demana a l’organització un partit nou.',
  joinGameChanged:
    'L’organització acaba de canviar un equip. Revisa el que has triat i torna a començar.',
  gamesPrepare: 'Preparar un partit',
  prepareTitle: 'Preparar un partit',
  prepareHint: 'Qui obri el seu enllaç només tria l’hora d’inici, el sorteig i els colors.',
  prepareTeam: 'Tria un equip',
  prepareSettings: 'Regles i estadístiques',
  prepareSettingsHint:
    'Les de la divisió, si no les canvies aquí. Els canvis posteriors a la divisió no afecten aquest partit.',
  prepareCreate: 'Crear partit',
  prepareNoDivisions: 'Primer afegeix una divisió amb dos equips.',
  prepareFewTeams: 'Aquesta divisió necessita dos equips.',
  prepareGone: 'S’acaba d’eliminar la divisió o un equip. Tanca això i torna-ho a provar.',
  prepareLoadingTeams: 'Carregant els equips…',
  gamePrepared: 'Preparat',
  gameTeamRemoved: 'Equip eliminat',
  gameLinkButton: 'Enllaç d’anotador de {match}',
  gameLinkTitle: 'Enllaç d’anotador',
  gameLinkHint: 'Dona’l a qui hagi d’anotar aquest partit. Comença aquest partit i cap altre.',
  gameLinkRenewConfirm:
    'L’enllaç actual de "{name}" deixa de funcionar, i qui l’anoti necessitarà el nou.',
  gameDeletePrepared: 'Vols eliminar {match}? El seu enllaç deixa de funcionar. No es pot desfer.',
  menuShareGame: 'Comparteix l’enllaç del partit',
  shareGameHint: 'Qui l’obri pot veure aquest partit en directe i agafar-ne el control.',
  takeControl: 'Agafa el control',
  takeControlTitle: 'Vols agafar el control?',
  takeControlConfirm: 'Aquest mòbil anotarà el partit, i el que l’anota ara deixarà de fer-ho.',
  takeControlOffline:
    'El mòbil que anotava està sense connexió. Pot tenir accions sense enviar: pregunta a qui el tingui.',
  takeControlLeaves: 'S’abandonarà el partit que es juga en aquest mòbil.',
  takeControlFailed: 'No s’ha pogut agafar el control. Cal connexió.',
  takeControlFinished: 'El partit ha acabat: ja no se’n pot agafar el control.',
  watchingOther: 'Ara un altre mòbil anota aquest partit.',
  watchGame: 'Mira en directe',
  joinOtherTab:
    'Aquest partit també era obert en una altra pestanya. Continua aquí per anotar-lo en aquesta.',
  joinContinue: 'Continuar el partit',
  joinAnother: 'Començar un altre partit',
  joinWaterHint: 'Desactiva-ho per jugar aquest partit sense.',
  joinRevoked: 'Aquest enllaç s’ha anul·lat. Demana el nou a l’organització.',
  joinNotFound:
    'Aquest enllaç no funciona. Comprova que sigui complet o demana’l a l’organització.',
  joinTooMany: 'Massa peticions. Espera un minut i torna-ho a provar.',
  publicNotFound: 'No hi ha cap torneig en aquesta adreça. Comprova que l’enllaç sigui complet.',
  filterDay: 'Dia',
  filterAllDays: 'Tots',
  filterNoGames: 'Cap partit amb aquests filtres.',
  filterTeam: 'Equip',
  filterAllDivisions: 'Totes',
};
