import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { addArrivalTimes, commandIconName, commandKind, incomingColumns, isIncomingsPage, parseClockTime, parseCountdown, readIncomingCommands, readWatchtowerIntel } from '../../src/shared/incomings.mjs';

const fixtureHtml = await readFile(new URL('../fixtures/watchtower-highlight/incomings.html', import.meta.url), 'utf8');
const CDN = 'https://dsen.innogamescdn.com/asset/be1696a9/graphic';

function page(html = fixtureHtml) {
  const window = new Window({ url: 'https://en158.example/game.php?village=1814&screen=overview_villages&mode=incomings' });
  window.document.body.innerHTML = html;
  return window.document;
}

function row(iconsHtml, extra = '') {
  return page(`<table id="incomings_table"><tr><td><span class="quickedit" data-id="5"><span class="icon-container">${iconsHtml}</span><span class="quickedit-label">Label</span></span></td>${extra}</tr></table>`).querySelector('tr');
}

test('names command icons and ignores other images', () => {
  assert.equal(commandIconName(`${CDN}/command/attack_small.webp`), 'attack_small');
  assert.equal(commandIconName(`${CDN}/command/attack_large.png?1`), 'attack_large');
  assert.equal(commandIconName(`${CDN}/unit/tiny/snob.webp`), null);
  assert.equal(commandIconName(null), null);
  assert.equal(commandKind(['attack_medium']), 'attack');
  assert.equal(commandKind(['support']), 'support');
  assert.equal(commandKind([]), 'other');
});

test('reads every command row with its villages, player, distance and watchtower intel', () => {
  const commands = readIncomingCommands(page());
  assert.equal(commands.length, 103);
  assert.ok(commands.every((command) => command.kind === 'attack'));
  const first = commands[0];
  assert.equal(first.id, '1621634326');
  assert.equal(first.label, 'Ram, Village 1 (564|421) , K45');
  assert.deepEqual(first.target, { id: '2256', label: 'Home 140 (452|517) K54', x: 452, y: 517, coord: '452|517' });
  assert.deepEqual(first.origin, { id: '9065', label: 'Village 1 (564|421) K45', x: 564, y: 421, coord: '564|421' });
  assert.deepEqual(first.player, { id: '1000001', name: 'Player 1' });
  assert.equal(first.distance, 147.5);
  assert.deepEqual(first.watchtower, { icons: ['attack_small'], size: 'small', pending: false, noble: false, detectionTime: 1797745946 });
});

test('counts the four small attacks and the 99 a watchtower has not seen yet', () => {
  const commands = readIncomingCommands(page());
  assert.equal(commands.filter((command) => command.watchtower.size === 'small').length, 4);
  assert.equal(commands.filter((command) => command.watchtower.pending).length, 99);
  const unseen = commands.find((command) => command.id === '700693488');
  assert.deepEqual(unseen.watchtower, { icons: ['attack'], size: null, pending: true, noble: false, detectionTime: 1797797490 });
});

test('a nobleman label icon the player added is not a watchtower nobleman', () => {
  const labelled = readIncomingCommands(page()).find((command) => command.id === '963962639');
  assert.equal(labelled.watchtower.noble, false);
  assert.equal(labelled.watchtower.pending, true);
});

test('reads medium and large attacks and a watchtower nobleman', () => {
  const medium = readWatchtowerIntel(row(`<img src="${CDN}/command/attack_medium.webp">`));
  assert.equal(medium.size, 'medium');
  const large = readWatchtowerIntel(row(`<span class="tooltip"><img src="${CDN}/command/attack_large.webp"></span><span><img src="${CDN}/command/snob.webp"></span>`, '<td><span class="watchtower-timer" data-endtime=""></span></td>'));
  assert.deepEqual(large, { icons: ['attack_large', 'snob'], size: 'large', pending: false, noble: true, detectionTime: null });
  const outOfRange = readWatchtowerIntel(row(`<img src="${CDN}/command/attack.webp">`));
  assert.deepEqual(outOfRange, { icons: ['attack'], size: null, pending: false, noble: false, detectionTime: null });
});

test('finds columns by their sort links even when the order differs', () => {
  const document = page(`<table id="incomings_table">
    <tr><th>Command</th><th><a href="?order=distance">D</a></th><th><a href="?order=start_player_name">P</a></th><th><a href="?order=start_village_name">O</a></th><th><a href="?
      &amp;order=target_name">T</a></th></tr>
    <tr><td><a href="/game.php?screen=info_command&amp;id=9"><img src="${CDN}/command/support.webp"></a></td><td>12,5</td><td><a href="/game.php?screen=info_player&amp;id=3">Bob</a></td><td><a href="/game.php?screen=info_village&amp;id=4">Far (100|100) K11</a></td><td><a href="/game.php?village=8&amp;screen=overview">Mine (101|101) K11</a></td></tr>
    <tr><th>select all</th></tr></table>`);
  const [command] = readIncomingCommands(document);
  assert.equal(command.id, '9');
  assert.equal(command.kind, 'support');
  assert.equal(command.distance, 12.5);
  assert.equal(command.player.name, 'Bob');
  assert.equal(command.origin.id, '4');
  assert.equal(command.target.id, '8');
  assert.equal(readIncomingCommands(document).length, 1);
});

test('explains when the incoming table is missing', () => {
  assert.throws(() => readIncomingCommands(new Window().document), /Overviews, Incoming/);
});

test('reads clock times and countdowns', () => {
  assert.equal(parseClockTime('today at 19:47:53:868'), ((19 * 60 + 47) * 60 + 53) * 1000 + 868);
  assert.equal(parseClockTime('on 22.12. at 08:17:59'), ((8 * 60 + 17) * 60 + 59) * 1000);
  assert.equal(parseClockTime('at 1:02:03:5'), 3723500);
  assert.equal(parseClockTime('25:00:00'), null);
  assert.equal(parseClockTime('soon'), null);
  assert.equal(parseCountdown(' 74:51:56 '), 74 * 3600 + 51 * 60 + 56);
  assert.equal(parseCountdown('0:00:09'), 9);
  assert.equal(parseCountdown('done'), null);
});

test('reads the arrival time and countdown of each command', () => {
  const commands = readIncomingCommands(page());
  const [first] = commands;
  assert.equal(first.arrivalTime, ((19 * 60 + 47) * 60 + 53) * 1000 + 868);
  assert.equal(first.arrivesIn, 23 * 60 + 31);
  assert.equal(first.arrivesAt, first.arrivalTime, 'today');
  const tomorrow = commands.find((command) => command.row.cells[5].textContent.includes('tomorrow'));
  assert.equal(tomorrow.arrivesAt, tomorrow.arrivalTime + 86400000);
  const last = commands.at(-1);
  assert.match(last.row.cells[5].textContent, /on 23\.12\. at 22:16:18:/);
  assert.equal(last.arrivesAt, last.arrivalTime + 3 * 86400000);
});

test('works out the day of each arrival across midnight', () => {
  // Read at 23:59:59.500: one attack lands in 1 s (00:00:00.500 tomorrow), one in 0 s (today).
  const at = (h, m, s, ms = 0) => ((h * 60 + m) * 60 + s) * 1000 + ms;
  const commands = addArrivalTimes([
    { arrivalTime: at(0, 0, 0, 500), arrivesIn: 1 },
    { arrivalTime: at(23, 59, 59, 900), arrivesIn: 0 },
    { arrivalTime: null, arrivesIn: 60 },
    { arrivalTime: at(10, 0, 0), arrivesIn: null },
  ]);
  assert.equal(commands[0].arrivesAt, 86400000 + 500);
  assert.equal(commands[1].arrivesAt, at(23, 59, 59, 900));
  assert.ok(Math.abs(commands[2].arrivesAt - (at(23, 59, 59, 500) + 60000)) <= 1000);
  assert.equal(commands[3].arrivesAt, at(10, 0, 0));
  assert.deepEqual(addArrivalTimes([{ arrivalTime: null, arrivesIn: null }]).map((command) => command.arrivesAt), [null]);
});

test('finds the arrival column and the incoming overview', () => {
  assert.equal(incomingColumns(page().getElementById('incomings_table')).arrival, 5);
  const open = (url, gameData) => { const window = new Window({ url }); window.game_data = gameData; return window; };
  assert.equal(isIncomingsPage(open('https://en158.example/game.php?village=1&screen=overview_villages&mode=incomings')), true);
  assert.equal(isIncomingsPage(open('https://en158.example/game.php?village=1&screen=overview_villages', { screen: 'overview_villages', mode: 'incomings' })), true, 'mode remembered by the game');
  assert.equal(isIncomingsPage(open('https://en158.example/game.php?village=1&screen=overview_villages', { screen: 'overview_villages', mode: 'units' })), false);
  assert.equal(isIncomingsPage(open('https://en158.example/game.php?screen=overview', { screen: 'overview' })), false);
});
