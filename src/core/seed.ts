import { getNationalHolidaysInRange } from "./calendar";
import type { BackupPayloadV1, Holiday } from "./types";

const SEED_TIMESTAMP = "2026-08-03T12:00:00.000Z";

export function createDemoSeed(): BackupPayloadV1 {
  const startDate = "2026-08-03";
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
        // 1. Modo Fórmula Livre + Calendário -> status SEGURO + simulador ALCANÇÁVEL (SUB pendente)
        {
          id: "demo-sub-ia",
          semesterId: "demo-sem-2026-2",
          name: "Aplicações de IA Generativa",
          code: "1004767",
          workloadMode: "calendar",
          totalHours: 64,
          hoursPerClass: 2,
          schedule: [
            { weekday: 1, classesCount: 1 }, // Seg 2h
            { weekday: 3, classesCount: 1 }, // Qua 2h
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "formula",
          formula: "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 2. Modo Guiado Ponderado + Calendário -> status ATENÇÃO (margem baixa) + simulador ALCANÇÁVEL
        {
          id: "demo-sub-so",
          semesterId: "demo-sem-2026-2",
          name: "Sistemas Operacionais",
          code: "1001204",
          workloadMode: "calendar",
          totalHours: 60,
          hoursPerClass: 2,
          schedule: [
            { weekday: 2, classesCount: 2 }, // Ter 4h (2 aulas geminadas)
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "guided_weighted",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 3. Modo Guiado Aritmético + Manual (60h, 2h/aula) -> status REPROVADO por falta (8 aulas = 16h > 15h)
        {
          id: "demo-sub-calc",
          semesterId: "demo-sem-2026-2",
          name: "Cálculo Numérico",
          code: "0802105",
          workloadMode: "manual",
          totalHours: 60,
          hoursPerClass: 2,
          schedule: [
            { weekday: 4, classesCount: 2 }, // Qui 4h
          ],
          minAttendancePct: 75,
          passingGrade: 6.0,
          gradingMode: "guided_arithmetic",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
        },
        // 4. Modo Fórmula Livre com clamp + Calendário -> status SEGURO + já aprovado
        {
          id: "demo-sub-ihc",
          semesterId: "demo-sem-2026-2",
          name: "Interação Humano-Computador",
          code: "1001510",
          workloadMode: "calendar",
          totalHours: 60,
          hoursPerClass: 2,
          schedule: [
            { weekday: 5, classesCount: 2 }, // Sex 4h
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
        // IA Generativa: 1 falta de 1 aula (2h) -> seguro
        {
          id: "demo-abs-1",
          subjectId: "demo-sub-ia",
          date: "2026-08-19",
          classesMissed: 1,
          note: "Consulta odontológica",
          createdAt: "2026-08-19T18:00:00.000Z",
        },
        // Sistemas Operacionais: ~17 terças * 2 = 34 aulas (68h) -> 25% = 17h -> 8 aulas max.
        // 3 dias perdidos (6 aulas = 12h) -> 2 aulas (1 dia) restantes -> atencao
        {
          id: "demo-abs-2",
          subjectId: "demo-sub-so",
          date: "2026-08-18",
          classesMissed: 2,
          note: "Gripe forte (dia inteiro)",
          createdAt: "2026-08-18T18:00:00.000Z",
        },
        {
          id: "demo-abs-3",
          subjectId: "demo-sub-so",
          date: "2026-09-15",
          classesMissed: 2,
          note: "Participação em evento acadêmico",
          createdAt: "2026-09-15T18:00:00.000Z",
        },
        {
          id: "demo-abs-4",
          subjectId: "demo-sub-so",
          date: "2026-10-20",
          classesMissed: 2,
          note: "Imprevisto pessoal",
          createdAt: "2026-10-20T18:00:00.000Z",
        },
        // Cálculo Numérico (manual 60h, 2h/aula -> 15h = 7 aulas max): 4 dias de 2 aulas = 8 aulas (16h) -> reprovado
        {
          id: "demo-abs-5",
          subjectId: "demo-sub-calc",
          date: "2026-08-13",
          classesMissed: 2,
          createdAt: "2026-08-13T18:00:00.000Z",
        },
        {
          id: "demo-abs-6",
          subjectId: "demo-sub-calc",
          date: "2026-08-27",
          classesMissed: 2,
          createdAt: "2026-08-27T18:00:00.000Z",
        },
        {
          id: "demo-abs-7",
          subjectId: "demo-sub-calc",
          date: "2026-09-17",
          classesMissed: 2,
          createdAt: "2026-09-17T18:00:00.000Z",
        },
        {
          id: "demo-abs-8",
          subjectId: "demo-sub-calc",
          date: "2026-10-08",
          classesMissed: 2,
          note: "Excedeu limite de 75%",
          createdAt: "2026-10-08T18:00:00.000Z",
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
