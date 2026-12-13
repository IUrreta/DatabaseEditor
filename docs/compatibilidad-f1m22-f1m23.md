# Compatibilidad con F1 Manager 2022 y 2023

Las consultas del editor están escritas para el esquema de F1 Manager 2024. En lugar de
ramificar cientos de consultas, al abrir una partida antigua se hace que su base de datos
*parezca* de 2024 (`src/js/backend/compat/`):

- **Columnas que faltan**: una `TEMP VIEW` con el mismo nombre tapa la tabla real (SQLite
  busca primero en el esquema temporal) y añade las columnas al final, con un valor por
  defecto (p. ej. `RaceFormula = 1`, `WeekendType = 0`).
- **Tablas renombradas o divididas**: vistas sobre las tablas reales
  (`Staff_BasicData`/`Staff_GameData` ← `Staff_CommonData`,
  `Parts_Designs_StatValues` ← `Parts_DesignStatValues`).
- **Funciones que el juego no tiene** (sprints, F2/F3, mentalidad, colores de equipo…):
  `TEMP TABLE` vacías.

Las escrituras pasan por triggers `INSTEAD OF` a las tablas reales. Todo vive en el esquema
`temp`, así que **nada de esto se guarda en el archivo**. Cada shim solo se aplica si a la
base de datos le falta lo que aporta: con una partida de 2024 no se aplica ninguno.

Los triggers que crea el editor sí se guardan en la partida y los ejecuta el juego, donde
las vistas temporales no existen. Por eso, en una partida antigua no se guarda ningún trigger
que use algo emulado (se avisa por consola y se omite). Funciones afectadas en 2022:
congelar desarrollo, los niveles de dificultad que tocan peso o diseño de piezas,
congelar mentalidad y la sincronización automática de motores personalizados.

## Estado

| | F1M22 | F1M23 |
|---|---|---|
| Probado con partidas reales | Sí (10 partidas, de Jordan-Soria/F1Manager2023Mod) | Sí (una partida en la temporada 2027) |
| Cargar, ver y editar | Sí, todas las pestañas sin errores | Sí, todas las pestañas sin errores |
| Crear pilotos/staff | No (bloqueado con aviso) | Sí (se omiten las columnas que solo existen en 2024) |
| Parrilla F2/F3 en Transfers | No (oculta: el 22 no guarda clasificaciones de F2/F3) | Sí, sin reservas de F1 (ver abajo) |
| Mod temporada 2025 | No (solo 2024) | No (solo 2024) |

Antes de 2024, `Staff_Contracts` admite un solo contrato vigente por persona
(`UNIQUE(StaffID, ContractType)`), así que un reserva de F1 no puede correr a la vez en F2/F3.
En el 23 la lista de la parrilla F2/F3 no ofrece pilotos con contrato de F1, y el backend
rechaza el cambio si se pide.

Además: en 2022 las piezas no tienen peso (stat 15), así que el rendimiento usa el peso
estándar.

## Interfaz con una partida del 22

El pie de página marca **22** (en rojo) a la izquierda de 23 y 24. Internamente el 22 usa
la configuración del 23 (`yearIteration = "23"`), y el worker envía además el mensaje
`Game edition` con `"22"`, que pone la clase `game-22` en `body`. Con esa clase se ocultan
los elementos marcados con `game22-hidden`:

- Pestaña Mods (mod temporada 2025).
- Importar y crear pilotos/staff.
- Dificultad (peso, mejora de diseño e investigación: dependen de triggers no compatibles).
- Congelar desarrollo (Performance › More options).
- Sprint/ATA y carreras de F2/F3 en el calendario, y "Remove sprints".
- Selector F1/F2/F3 del Records Hub y de Transfers.
- Superlicencia y Marketability del piloto.

La mentalidad ya estaba oculta para el 23.

## Comprobar una partida

```
npm run check:save -- "ruta/a/la/partida.sav"
```

Aplica la capa de compatibilidad sobre una copia y prepara cada consulta del backend,
listando las que siguen fallando. Es la forma rápida de validar una partida de F1M23.
