import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { commandIconName, commandKind, readIncomingCommands, readWatchtowerIntel } from '../../src/shared/incomings.mjs';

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
