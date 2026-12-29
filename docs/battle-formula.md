# Battle formula

`src/shared/battle-sim.mjs` recreates the game's battle maths so that Nukes to Clear can count nukes without running the game's simulator again and again (that would send many automated requests). The simulator calculates on the server: the page's `Simulator.js` holds no battle maths. InnoGames publishes no formula, so this one was fitted to the simulator's own results.

**Evidence:** `test/fixtures/battle-sim/simulator-cases.json`, results of the in-game simulator on en158 (no archers, with paladin), collected on 2026-12-29 with morale 100, the night bonus off and no flags or buffs; luck 0 and morale 100 except in the `luck-…` and `morale-…` cases. `test/shared/battle-sim.test.mjs` checks that the formula reproduces every case exactly: every unit lost and the wall after.

## Unit stats

Taken from each world's `interface.php?func=get_unit_info` (`attack`, `defense`, `defense_cavalry`, `defense_archer`), never hard-coded. Worlds differ: the help wiki's 2011 unit table gives the swordsman 15 cavalry defence, while en158 gives 25.

Each unit attacks as one type: infantry (spear, sword, axe, ram, catapult, noble), cavalry (light, heavy, paladin) or archer (archer, mounted archer; **unverified**, the fitted world has no archers). Units with 0 attack (scout) add nothing to an attack. All defending units defend, scouts and militia included.

## The formula

1. **Attack:** A<sub>type</sub> = Σ count × attack for each type; A = (A<sub>infantry</sub> + A<sub>cavalry</sub> + A<sub>archer</sub>) × morale × (1 + luck), with luck from −25% to +25% and morale up to 100%.
2. **Troops' defence:** Σ count × (defense × A<sub>infantry</sub> + defense_cavalry × A<sub>cavalry</sub> + defense_archer × A<sub>archer</sub>) / (A<sub>infantry</sub> + A<sub>cavalry</sub> + A<sub>archer</sub>). Each defender is weighted by the mix of the attack (luck and morale don't change the mix).
3. **Rams before the battle:** ram power p = rams / (4 × 1.09<sup>wall</sup>). The battle is fought at wall level w = max(wall − round(p), floor(wall / 2)). Without rams w = wall.
4. **Total defence:** D = (troops' defence + base(w)) × 1.037<sup>w</sup>.
5. **Result:** if A > D the attacker wins: every defender dies and the attacker loses round(count × (D / A)<sup>1.5</sup>) of each unit. Otherwise the defender wins: the attacker loses everything and the defender loses round(count × (A / D)<sup>1.5</sup>) of each unit.
6. **Wall after a lost attack:** max(0, wall − round(p × (A / D)<sup>1.5</sup>)), with p from the wall before the battle. After a won attack the village is cleared, so Nukes to Clear needs no wall; the simulator's result for it is not modelled.

Rounding is to the nearest whole number throughout: rounding down fails cases such as `stack-rams-130` (ram power 5.8 → 6) and `empty-wall-10`.

## Luck

Luck scales only the attack (step 1). It does not change the rams' power or the wall in battle (`luck-plus-25-stack-rams-300` and `luck-minus-25-stack-rams-300` still fight at wall 10). It changes the wall after a lost attack only through the loss ratio: wall 20 drops to 18 with +25% and to 19 with −25%. Six cases (−25, −10 and +25; defender wins and attacker wins) match exactly.

## Morale

Morale scales the attack like luck, and the two multiply: `morale-50-luck-minus-25-stack-rams-300` fits morale × (1 + luck) and not morale + luck. Morale doesn't weaken the rams either: with 300 rams the battle is still fought at wall 10 at 50% morale. Five cases (30%, 50% and 70%; one with luck; defender wins and attacker wins) match exactly.

## Night bonus

During the night bonus the whole defence D (step 4: troops, the wall's base defence and its factor) is multiplied by the world's `night.def_factor` from `get_config`, usually 2. The attack, the rams' power and the wall in battle are unchanged; the losses and the wall after a lost attack change through the loss ratio, as with luck. **Unverified:** this follows the game's description of the bonus, not simulator runs (none of the cases above has it). One simulator run with the night bonus ticked would confirm it.

## Base defence of the wall

A village defends itself even when it is empty. The base is added before the wall bonus and uses the wall level in battle (after the rams; `chain-wall-carried` round 5 fits only that way). It is **not** the 20 + 50 × level that community guides give: it levels off at about 500.

| Wall in battle | 0 | 1 | 5 | 10 | 15 | 20 |
|---|---|---|---|---|---|---|
| Fits the sims | 20–48 | 91–100 | 333–339 | 450–462 | 496–501 | 501–505 |
| `WALL_BASE_DEFENCE` | 20 | 96 | 336 | 456 | 498 | 503 |

The levels in between are interpolated in a straight line (**estimated**). For a large stack the base changes a battle by a few units at most.

## Sources

- The in-game simulator (Rally point → Simulator): the cases above.
- The help wiki's [Wall](https://help.tribalwars.net/wiki/Wall) page: the "factor for defending troops" per level (4% at level 1, 44% at 10, 107% at 20), which is 1.037<sup>level</sup>. It gives no base defence.
- The help wiki's [Units](https://help.tribalwars.net/wiki/Units) page: base stats (2011); they differ from en158 for the swordsman.
- Community ram guides ([Cheesasaurus' guide to rams](https://tw.gamers411.net/articles/3-guides/4-combat/20-cheesasaurus-guide-to-using-rams), a [Scribd guide](https://www.scribd.com/document/241186066/A-Guide-to-Tribal-Wars)): ram power rams / (4 × 1.09<sup>wall</sup>) and the half-wall limit, both confirmed by the cases. Their base defence (20 + 50 × level) is not.

## Not modelled

Flags, paladin skills and items, relics, wall effectiveness, structural integrity, smithy tech levels and catapults' building damage. The simulator accepts many of these (its `BenefitCreator` offers defence power per unit, wall effectiveness, flag effectiveness and structural integrity for the defender), so they can be fitted the same way if a script needs them.
