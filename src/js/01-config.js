/* =====================================================================
   MÓDULO 1 · CONFIGURACIÓN Y CONSTANTES
   MÓDULO 2 · MODELO Y ESQUEMA DE DATOS (estado inicial vacío)
   ===================================================================== */

const CFG = {
  APP: 'ppp-empaque',
  SCHEMA: 1,
  MACHINE_COLORS: ['#438FE3', '#27B8BC', '#969FE8', '#C5A56A'],
  EXTRA_MACHINE_COLORS: ['#5FA8D3', '#7FC8A9', '#B48EDB', '#D49A6A'],
  SEM: { better: '#45C49A', worse: '#E36D78', stable: '#94A3B8', warn: '#E5BD40' },
  TYPES: [
    { id: 'falla', name: 'Falla de equipo' },
    { id: 'rotura', name: 'Rotura' },
    { id: 'ajuste', name: 'Ajustes de procesos' },
    { id: 'bloqueo', name: 'Bloqueo o atoramiento' },
    { id: 'operativo', name: 'Error operativo' }
  ],
  STATUSES: [
    { id: 'identificado', name: 'Identificado' },
    { id: 'analisis', name: 'En análisis' },
    { id: 'tratamiento', name: 'En tratamiento' },
    { id: 'validacion', name: 'En validación' },
    { id: 'resuelto', name: 'Resuelto' },
    { id: 'reabierto', name: 'Reabierto' }
  ],
  SHIFTS: [1, 2, 3, 4],
  EXEC_STATUS: [
    { id: 'propuesta', name: 'Propuesta' },
    { id: 'planificada', name: 'Planificada' },
    { id: 'en_curso', name: 'En ejecución' },
    { id: 'piloto', name: 'En prueba piloto' },
    { id: 'implementada', name: 'Implementada' },
    { id: 'descartada', name: 'Descartada' }
  ],
  APPROVAL: [
    { id: 'pendiente', name: 'Pendiente' },
    { id: 'aprobada', name: 'Aprobada' },
    { id: 'rechazada', name: 'Rechazada' }
  ],
  VALIDATION: [
    { id: 'pendiente', name: 'Pendiente de validación' },
    { id: 'eficaz', name: 'Mejora verificada' },
    { id: 'no_concluyente', name: 'No concluyente' },
    { id: 'no_eficaz', name: 'No eficaz' }
  ],
  TODO_STATUS: [{ id: 'pendiente', name: 'Pendiente' }, { id: 'en_curso', name: 'En curso' }, { id: 'hecha', name: 'Hecha' }],
  PRIORITY: [{ id: 'alta', name: 'Alta' }, { id: 'media', name: 'Media' }, { id: 'baja', name: 'Baja' }],
  FLOW_KINDS: [{ id: 'producto', name: 'Producto' }, { id: 'insumo', name: 'Insumo' }, { id: 'otro', name: 'Otro' }],
  FLOW_COLORS: ['#76C6FA', '#F1C51B', '#45C49A', '#E58FB8', '#B9A3F5', '#F09A5B', '#9FD8E8', '#D8E27A'],
  PROBLEM_PALETTE: ['#4F9BEA', '#2FC2C6', '#8E9CF0', '#D2B06F', '#6FB7F5', '#59D7C9', '#B2A6F2', '#E0C27F', '#3E7FCB', '#209A9E', '#7782D8', '#A98950'],
  UNK_LINE: '__unk',
  STEPS: [
    'Identificar el problema', 'Medir y caracterizar las pérdidas', 'Analizar el problema',
    'Determinar y validar la causa raíz', 'Proponer soluciones', 'Aprobar y probar las soluciones',
    'Implementar', 'Verificar y estandarizar'
  ],
  ISHIKAWA: ['Máquina', 'Método', 'Mano de obra', 'Material', 'Medición', 'Medio ambiente'],
  STORAGE_NOTE: 'El funcionamiento offline no implica cifrado. La información se guarda localmente en este navegador y los respaldos JSON deben gestionarse conforme a las políticas de la empresa.',
  MAX_AUTO_VERSIONS: 20
};

const KPI_DEFS = [
  ['fy26Annual', 'Minutos anuales de partida FY26'], ['fy26Weekly', 'Minutos semanales de partida'],
  ['fy27Weekly', 'Minutos semanales actuales FY27'], ['reduction', 'Reducción lograda'],
  ['avoided', 'Minutos evitados / adicionales'], ['progress', 'Avance general del proyecto'],
  ['nProblems', 'Problemas identificados'], ['nResolved', 'Problemas resueltos'], ['nReopened', 'Problemas reabiertos'],
  ['nWorse', 'Problemas que empeoraron'], ['nSolImpl', 'Soluciones implementadas'], ['nSolPending', 'Soluciones pendientes de validación'],
  ['nOverdue', 'Acciones vencidas'], ['nUpcoming', 'Próximas actividades (7 días)'], ['projection', 'Proyección anual estimada FY27'],
  ['economic', 'Impacto económico estimado']
];
const WIDGET_DEFS = [
  ['kpis', 'Indicadores principales'], ['evolution', 'Evolución de pérdidas'], ['ranking', 'Ranking combinado Score + Pareto'],
  ['priorities', 'Problemas prioritarios'], ['worst', 'Mayores deterioros'], ['best', 'Mayores mejoras'],
  ['alerts', 'Alertas de desvío'], ['relapse', 'Alertas de reincidencia'], ['next', 'Próximas acciones'],
  ['machines', 'Resumen por máquina'], ['project', 'Estado general del proyecto']
];

/** Construye la estructura inicial vacía (sin datos operativos). */
function defaultState() {
  const machines = [], lines = [], problems = [];
  const counts = [2, 4, 4, 4];
  const letters = ['A', 'B', 'C', 'D'];
  const origin = [[40, 40], [400, 40], [40, 300], [400, 300]];
  counts.forEach((n, i) => {
    const mid = 'm_' + letters[i].toLowerCase();
    const w = 40 + n * 70, h = 190;
    machines.push({
      id: mid, name: 'Máquina ' + letters[i], color: CFG.MACHINE_COLORS[i], desc: '', order: i,
      layout: { x: origin[i][0], y: origin[i][1], w, h, rot: 0 }, econ: { costPerMin: null, prodRate: null }
    });
    for (let k = 0; k < n; k++) {
      lines.push({ id: mid + '_l' + (k + 1), machineId: mid, name: 'L' + (k + 1), order: k,
        layout: { x: origin[i][0] + 20 + k * 70, y: origin[i][1] + 50, w: 56, h: 120, rot: 0 } });
    }
    problems.push(newProblem(mid, 0));
  });
  const phases = [
    { id: 'f1', name: 'Diagnóstico y causa raíz', start: 1, end: 3 },
    { id: 'f2', name: 'Solución y aprobación', start: 4, end: 5 },
    { id: 'f3', name: 'Pruebas piloto', start: 6, end: 7 },
    { id: 'f4', name: 'Implementación', start: 8, end: 10 },
    { id: 'f5', name: 'Medición y cierre', start: 11, end: 12 }
  ].map((p) => Object.assign(p, { owner: '', actualStart: '', actualEnd: '', notes: '' }));
  return {
    app: CFG.APP, schema: CFG.SCHEMA,
    meta: { created: Date.now(), updated: Date.now(), rev: 0, lastBackup: null },
    settings: {
      weeksPerYear: 52, projectStart: '', fy27Start: '2026-08-30', fy27Cutoff: '',
      deviationThreshold: 10, stableTolerance: 0, rankWeights: { score: 50, loss: 50 }, rankSource: 'fy26',
      currentSource: 'manual', econ: { currency: 'ARS', costPerMin: null, prodRate: null, prodUnit: '' },
      snap: true, gridSize: 10
    },
    machines, lines, sectors: [], flows: [], deps: [], problems,
    fy27: { periods: [], records: {}, lineRecords: {} },
    events: [], sessions: [], solutions: [], people: [],
    score: {
      criteria: ['Pérdidas', 'Frecuencia', 'Impacto productivo', 'Urgencia', 'Riesgo'].map((n, i) => ({
        id: 'c' + (i + 1), name: n, weight: 20, min: 0, max: 5, dir: 'asc'
      }))
    },
    plan: {
      phases,
      steps: CFG.STEPS.map((name, i) => ({ id: 's' + (i + 1), name, phaseId: ['f1', 'f1', 'f1', 'f1', 'f2', 'f3', 'f4', 'f5'][i] })),
      diagDays: buildDiagDays(''),
      todos: [], progressHistory: []
    },
    log: [],
    scenarios: {
      refSource: 'fy26',
      list: ['pesimista', 'esperado', 'optimista'].map((k) => ({ id: k, name: k[0].toUpperCase() + k.slice(1), byProblem: {}, byMachine: {}, machineMode: {} }))
    },
    reports: { drafts: [], history: [] },
    dashboard: { kpis: KPI_DEFS.slice(0, 4).map((k) => k[0]).concat(['progress', 'nProblems', 'nWorse', 'nOverdue']), widgets: WIDGET_DEFS.map((w) => ({ id: w[0], visible: true })), evoSource: 'fy27' },
    filters: { machines: [], lines: [], problems: [], types: [], periods: [] },
    discrepancyNotes: [], spcBaselines: [], ideas: [], presentation: { items: ['g_pareto', 'g_cmp_machine', 'g_divergent', 'g_trend'] },
    ui: { tab: 'inicio' }
  };
}

function newProblem(machineId, idx) {
  return {
    id: U.uid('p'), machineId, title: '', desc: '', lineIds: [], types: [], status: 'identificado',
    statusHistory: [{ date: Date.now(), from: null, to: 'identificado' }],
    fy26: null, fy26Lines: {}, manualWeekly: null, owner: '', start: '', due: '',
    steps: [false, false, false, false, false, false, false, false],
    notes: '', results: '', lessons: '', related: [], archived: false,
    whys: ['', '', '', '', ''], rootCause: '', rootVerified: false,
    ishikawa: { branches: CFG.ISHIKAWA.map((n, i) => ({ id: 'b' + i, name: n, causes: [] })) },
    evidence: [], evalValues: {}, evalComment: '', evals: [],
    colorIdx: idx || 0, created: Date.now()
  };
}

function buildDiagDays(start) {
  const acts = [
    ['Relevar registros oficiales de paradas', 'Recorrer el sector y validar alcance', 'Registrar eventos observados'],
    ['Observación de paradas en planta', 'Registrar eventos observados', 'Revisar registros del día'],
    ['Cruce de problemas por línea', 'Observación de paradas en planta', 'Registrar eventos observados'],
    ['Análisis de causas (5 porqués / Ishikawa)', 'Validar causas con evidencias', 'Consolidar diagnóstico']
  ];
  const days = [];
  for (let w = 0; w < 3; w++) {
    for (let d = 0; d < 4; d++) {
      const n = w * 4 + d + 1;
      const set = w === 0 ? acts[d === 0 ? 0 : 1] : w === 1 ? acts[2] : acts[3];
      days.push({
        id: 'd' + n, n, week: w + 1, date: start && U.isISO(start) ? U.addDays(start, w * 7 + d) : '',
        activities: set.map((t, i) => ({ id: 'a' + n + '_' + i, text: t, done: false })),
        plannedHours: 5, realHours: null, notes: '', results: ''
      });
    }
  }
  return days;
}
