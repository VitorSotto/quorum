import { getNationalHolidaysInRange } from "./calendar";
import type { BackupPayloadV1, Holiday } from "./types";

const SEED_TIMESTAMP = "2026-08-03T12:00:00.000Z";

export function createDemoSeed(): BackupPayloadV1 {
  const startDate = "2026-08-10";
  const endDate = "2026-12-05";

  const holidays: Holiday[] = [
    ...getNationalHolidaysInRange(startDate, endDate),
    {
      date: "2026-10-13",
      name: "Recesso Acadêmico (Emenda)",
      source: "custom" as const,
    },
  ].sort((a, b) => a.date.localeCompare(b.date));

  return {
    schemaVersion: 1,
    exportedAt: SEED_TIMESTAMP,
    app: "quorum",
    data: {
      semesters: [
        {
          id: "demo-sem-2026-2",
          name: "2026/2",
          startDate,
          endDate,
          holidays,
          isActive: true,
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
      ],
      subjects: [
        // 1. 60h Padrão (1 aula/semana = 4h, Terça -> 16 semanas letivas = 64h -> máx. 4 faltas)
        // Modo Fórmula Livre + Calendário -> status SEGURO + simulador ALCANÇÁVEL (SUB pendente)
        {
          id: "demo-sub-ia",
          semesterId: "demo-sem-2026-2",
          name: "Aplicações de IA Generativa",
          code: "1004767",
          workloadMode: "calendar",
          totalHours: 64,
          hoursPerClass: 4,
          schedule: [
            { weekday: 2, classesCount: 1 }, // Ter 4h (padrão 1 aula/semana)
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "formula",
          formula: "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 2. 60h Customizado (professor divide em 2 chamadas de 2h/dia, Quinta -> 17 quintas * 2 = 34 chamadas / 68h -> máx. 8 chamadas)
        // Modo Guiado Ponderado + Calendário -> status ATENÇÃO (margem baixa) + simulador ALCANÇÁVEL
        {
          id: "demo-sub-so",
          semesterId: "demo-sem-2026-2",
          name: "Sistemas Operacionais",
          code: "1001204",
          workloadMode: "calendar",
          totalHours: 68,
          hoursPerClass: 2,
          schedule: [
            { weekday: 4, classesCount: 2 }, // Qui 4h (2 chamadas de 2h — customizado)
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "guided_weighted",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 3. 60h/16 semanas Padrão (Manual 64h, 4h/aula -> 16 aulas, máx. 4 faltas) -> status REPROVADO por falta (5 faltas = 20h > 16h)
        {
          id: "demo-sub-calc",
          semesterId: "demo-sem-2026-2",
          name: "Cálculo Numérico",
          code: "0802105",
          workloadMode: "manual",
          totalHours: 64,
          hoursPerClass: 4,
          schedule: [
            { weekday: 3, classesCount: 1 }, // Qua 4h (padrão 1 aula/semana)
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "guided_arithmetic",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 4. 30h Padrão (1 aula/semana = 2h, Sexta -> 16 semanas letivas descontando 20/11 = 32h -> máx. 4 faltas)
        // Modo Fórmula Livre com clamp + Calendário -> status SEGURO + já aprovado
        {
          id: "demo-sub-ihc",
          semesterId: "demo-sem-2026-2",
          name: "Interação Humano-Computador",
          code: "1001510",
          workloadMode: "calendar",
          totalHours: 32,
          hoursPerClass: 2,
          schedule: [
            { weekday: 5, classesCount: 1 }, // Sex 2h (30h padrão, 1 aula/semana)
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "formula",
          formula: "clamp(0.5 * T1 + 0.5 * T2 + BONUS, 0, 10)",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
      ],
      absences: [
        // IA Generativa (16 aulas de 4h, máx. 4 faltas): 1 falta (4h) -> seguro (restam 3)
        {
          id: "demo-abs-1",
          subjectId: "demo-sub-ia",
          date: "2026-08-18",
          classesMissed: 1,
          note: "Consulta odontológica",
          createdAt: "2026-08-18T18:00:00.000Z",
        },
        // Sistemas Operacionais (17 quintas * 2 chamadas de 2h = 34 aulas / 68h -> máx. 8 chamadas):
        // 7 chamadas perdidas (3 dias inteiros + 1 meio-período = 14h) -> resta 1 chamada -> atencao
        {
          id: "demo-abs-2",
          subjectId: "demo-sub-so",
          date: "2026-08-20",
          classesMissed: 2,
          note: "Gripe forte (dia inteiro)",
          createdAt: "2026-08-20T18:00:00.000Z",
        },
        {
          id: "demo-abs-3",
          subjectId: "demo-sub-so",
          date: "2026-09-17",
          classesMissed: 2,
          note: "Participação em evento acadêmico",
          createdAt: "2026-09-17T18:00:00.000Z",
        },
        {
          id: "demo-abs-4",
          subjectId: "demo-sub-so",
          date: "2026-10-15",
          classesMissed: 2,
          note: "Imprevisto pessoal",
          createdAt: "2026-10-15T18:00:00.000Z",
        },
        {
          id: "demo-abs-4b",
          subjectId: "demo-sub-so",
          date: "2026-10-29",
          classesMissed: 1,
          note: "Saiu no intervalo (1 chamada de 2h)",
          createdAt: "2026-10-29T18:00:00.000Z",
        },
        // Cálculo Numérico (manual 64h, 4h/aula -> 16 aulas, máx. 4 faltas): 5 faltas = 20h -> reprovado
        {
          id: "demo-abs-5",
          subjectId: "demo-sub-calc",
          date: "2026-08-12",
          classesMissed: 1,
          createdAt: "2026-08-12T18:00:00.000Z",
        },
        {
          id: "demo-abs-6",
          subjectId: "demo-sub-calc",
          date: "2026-08-26",
          classesMissed: 1,
          createdAt: "2026-08-26T18:00:00.000Z",
        },
        {
          id: "demo-abs-7",
          subjectId: "demo-sub-calc",
          date: "2026-09-16",
          classesMissed: 1,
          createdAt: "2026-09-16T18:00:00.000Z",
        },
        {
          id: "demo-abs-8",
          subjectId: "demo-sub-calc",
          date: "2026-10-07",
          classesMissed: 1,
          createdAt: "2026-10-07T18:00:00.000Z",
        },
        {
          id: "demo-abs-9",
          subjectId: "demo-sub-calc",
          date: "2026-10-21",
          classesMissed: 1,
          note: "Excedeu limite de 4 faltas (75%)",
          createdAt: "2026-10-21T18:00:00.000Z",
        },
      ],
      gradeVariables: [
        // IA Generativa: 0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)
        // P1=5.0, P2=4.5, L1=8.0, L2=9.0, SUB=null -> precisa SUB >= 6.25
        {
          id: "demo-var-ia-p1",
          subjectId: "demo-sub-ia",
          name: "P1",
          label: "Prova 1",
          maxGrade: 10,
          weight: 4,
          score: 5.0,
          sortOrder: 0,
        },
        {
          id: "demo-var-ia-p2",
          subjectId: "demo-sub-ia",
          name: "P2",
          label: "Prova 2",
          maxGrade: 10,
          weight: 4,
          score: 4.5,
          sortOrder: 1,
        },
        {
          id: "demo-var-ia-sub",
          subjectId: "demo-sub-ia",
          name: "SUB",
          label: "Prova Substitutiva",
          maxGrade: 10,
          weight: 0,
          score: null,
          sortOrder: 2,
        },
        {
          id: "demo-var-ia-l1",
          subjectId: "demo-sub-ia",
          name: "L1",
          label: "Lista 1",
          maxGrade: 10,
          weight: 1,
          score: 8.0,
          sortOrder: 3,
        },
        {
          id: "demo-var-ia-l2",
          subjectId: "demo-sub-ia",
          name: "L2",
          label: "Lista 2",
          maxGrade: 10,
          weight: 1,
          score: 9.0,
          sortOrder: 4,
        },
        // Sistemas Operacionais: Ponderada (P1=4, P2=4, T1=2) -> P2 pendente
        {
          id: "demo-var-so-p1",
          subjectId: "demo-sub-so",
          name: "P1",
          label: "Prova 1",
          maxGrade: 10,
          weight: 4,
          score: 5.5,
          sortOrder: 0,
        },
        {
          id: "demo-var-so-p2",
          subjectId: "demo-sub-so",
          name: "P2",
          label: "Prova 2",
          maxGrade: 10,
          weight: 4,
          score: null,
          sortOrder: 1,
        },
        {
          id: "demo-var-so-t1",
          subjectId: "demo-sub-so",
          name: "T1",
          label: "Trabalho Prático",
          maxGrade: 10,
          weight: 2,
          score: 7.5,
          sortOrder: 2,
        },
        // Cálculo Numérico: Aritmética (P1, P2 lançadas)
        {
          id: "demo-var-calc-p1",
          subjectId: "demo-sub-calc",
          name: "P1",
          label: "Prova 1",
          maxGrade: 10,
          weight: 1,
          score: 6.5,
          sortOrder: 0,
        },
        {
          id: "demo-var-calc-p2",
          subjectId: "demo-sub-calc",
          name: "P2",
          label: "Prova 2",
          maxGrade: 10,
          weight: 1,
          score: 7.0,
          sortOrder: 1,
        },
        // IHC: clamp(0.5 * T1 + 0.5 * T2 + BONUS, 0, 10) -> T1=8, T2=7, BONUS pendente -> já aprovado
        {
          id: "demo-var-ihc-t1",
          subjectId: "demo-sub-ihc",
          name: "T1",
          label: "Protótipo",
          maxGrade: 10,
          weight: 5,
          score: 8.0,
          sortOrder: 0,
        },
        {
          id: "demo-var-ihc-t2",
          subjectId: "demo-sub-ihc",
          name: "T2",
          label: "Avaliação Heurística",
          maxGrade: 10,
          weight: 5,
          score: 7.0,
          sortOrder: 1,
        },
        {
          id: "demo-var-ihc-bonus",
          subjectId: "demo-sub-ihc",
          name: "BONUS",
          label: "Participação Extra",
          maxGrade: 1,
          weight: 0,
          score: null,
          sortOrder: 2,
        },
      ],
    },
  };
}
