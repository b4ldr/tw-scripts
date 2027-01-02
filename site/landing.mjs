// `steps` are trusted HTML written here (not user input), shown under "How to use".
// `stage` is shown as a badge (for example 'alpha': untested in a live world, may change without notice).
// Landing page: lists each script with its quickbar code (built from this page's own URL, so forks and local
// builds point at themselves), a link to its stable release, a link to the latest build with its version, and a
// link to its mock test page. A toggle above the list picks the channel of every quickbar code: Stable (the
// default: the fixed URL stable/<id>/<id>.js, which serves the approved version, or the newest release while none
// is approved; read from stable/index.json, see APPROVAL.md) or Bleeding edge (the latest build of main). The choice is kept in localStorage.
export const SCRIPTS = [
  {
    id: 'farm-shaper',
    name: 'Farm Shaper',
    path: 'js/scripts/farm-shaper/farm-shaper.js',
    summary: 'Plans ram and catapult attacks from a scout report to shape barbarian farms: everything except the resource pits and warehouse comes down, wall first.',
    where: 'Run it on a scout report, then on the rally point and again on the attack confirmation page.',
    effect: 'Fills in forms only. You click Attack and Send yourself.',
    risk: 'safe',
    stage: 'alpha',
    steps: [
      'Scout the barbarian village you want to shape, then open the scout report and click the quickbar link.',
      'Review the plan. By default every building except the timber camp, clay pit, iron mine and warehouse is knocked down (headquarters and farm to level 1), with the rams for the wall in the first attack. Change any building\'s target level or order, or switch the strategy: <strong>Fewest catapults</strong> (one level per attack, the default) or <strong>Fewest attacks</strong> (one attack per building).',
      'Optional: open <strong>Settings</strong> to add an escort, limit catapults per attack or adjust damage multipliers, then <strong>Save settings as default</strong> to keep them for this world.',
      'Choose <strong>Save plan and open rally point</strong>, then click the quickbar link again on the rally point.',
      'Allow pop-ups for the game\'s site (your browser asks the first time), then choose <strong>Open attacks 1–20</strong>. One tab opens per attack, in reverse, so the <strong>last tab holds the first attack</strong>. Each tab\'s title shows its attack and target, for example <code>1/13 Barracks</code>.',
      'Keep the rally point tab with the dialog open: it fills each tab. Go to the last tab, press <strong>Enter</strong> to confirm, check the catapult target is selected, press <strong>Enter</strong> again to send, then close the tab and carry on with the one before it. Send the attacks in order.',
      'When the batch is done, choose <strong>Open attacks 21–40</strong>, and so on. The dialog shows each attack as filled, target set, sent or refused.',
      'If a tab\'s troops or catapult target were not filled in, click the quickbar link in that tab: it fills that tab\'s own attack.',
    ],
    tests: [{ label: 'Try the mock game', href: 'test-site/farm-shaper-test.html' }],
  },
  {
    id: 'support-distance',
    name: 'Support Distance',
    path: 'js/scripts/support-distance/support-distance.js',
    summary: 'Colours support by how far it has travelled, from green (close) to red (far): the support a village has received on its rally point, or the support your villages have sent on the support overview. Uses fixed distance bands or the closest and furthest support on the page.',
    where: 'Rally point Troops tab, or Overviews > Troops > Support.',
    effect: 'Only reads the page and colours it. Sends no requests.',
    risk: 'safe',
    stage: 'alpha',
    steps: [
      'For support a village has received: open its rally point, go to the <strong>Troops</strong> tab and click the quickbar link. Each row under <strong>Defenses</strong> is coloured by the distance from the supporting village.',
      'For support your villages have sent: open <strong>Overviews</strong>, <strong>Troops</strong>, <strong>Support</strong> and click the quickbar link. From any other page, the link takes you there first; click it again there. Each supported village is coloured by its distance from the village whose troops are there (the bold row above it).',
      'Colours go from green (close) to red (far). Hover over a distance to see the exact value.',
      'In the panel above the table, choose <strong>Relative to this village</strong> (the default: the closest supporting village is green, the furthest red) or <strong>Fixed distance</strong> (red beyond a distance you set; the legend counts the villages in each band). The choice is saved for this world in this browser.',
      'With <strong>Fixed distance</strong>, enter <strong>Red above (fields)</strong>, for example <code>100</code>, and choose <strong>Save</strong>. The bands below it are worked out for you: with 100 they are up to 20, 20–40, 40–60, 60–80 and 80–100 fields, from green to orange. <strong>Default</strong> restores 100.',
      'To pick support to end, tick the rows and use the game\'s own <strong>Send back</strong> (rally point) or <strong>Withdraw</strong> (overview) button yourself. With <strong>Fixed distance</strong>, <strong>Select green</strong> ticks every green row (the closest band) and unticks the rest. The script never sends anything.',
    ],
    tests: [{ label: 'Try the mock pages', href: 'test-site/support-distance-test.html' }],
  },
  {
    id: 'watchtower-highlight',
    name: 'Watchtower Highlight',
    path: 'js/scripts/watchtower-highlight/watchtower-highlight.js',
    summary: 'On watchtower worlds, colours your incoming attacks by the size the watchtower has seen: green for small, orange for medium, red for large. Attacks with a nobleman get a purple edge. A legend counts each size.',
    where: 'Overviews > Incoming.',
    effect: 'Only reads the page and colours it. Sends no requests.',
    risk: 'safe',
    stage: 'alpha',
    steps: [
      'Open <strong>Overviews</strong>, <strong>Incoming</strong> and click the quickbar link. From any other page, the link takes you to the incoming attacks first; click it again there.',
      'Each attack is coloured by the size your watchtower has seen: green for small (1–1000 troops), orange for medium (1000–5000) and red for large (5000+). An attack with a nobleman also gets a purple bar on its left.',
      'The panel above the table counts each size, plus the attacks <strong>Not seen yet</strong> (a watchtower will see them later; the game\'s <strong>Watchtower</strong> column shows when) and those with <strong>No watchtower intel</strong>.',
      'Attacks not seen yet keep the game\'s colours. Once the watchtower has seen them, reload the page and click the quickbar link again.',
      'Only the attacks on the current page are included. Use the game\'s own <strong>Ignore</strong>, <strong>Label</strong> or <strong>Request support</strong> buttons yourself: the script never sends anything.',
    ],
    tests: [{ label: 'Try the mock page', href: 'test-site/watchtower-highlight-test.html' }],
  },
  {
    id: 'incoming-tagger',
    name: 'Incoming Tagger',
    path: 'js/scripts/incoming-tagger/incoming-tagger.js',
    summary: 'Tag incoming attacks into your own categories (Snipe, Dodge, Needs support, Recap or any you add) from each row. The tag is kept in the game label, so it counts every time. Tagged rows are coloured, attacks landing in your night bonus are marked, and one line sums it up. Optionally sorts by village, then arrival.',
    where: 'Overviews > Incoming.',
    effect: 'Reads the page and your night bonus setting, and colours the page. Renames an attack (to add or remove a tag) only when you choose to, one per click.',
    risk: 'changes',
    stage: 'alpha',
    steps: [
      'Open <strong>Overviews</strong>, <strong>Incoming</strong> and click the quickbar link. From any other page, the link takes you to the incoming attacks first; click it again there. Only the attacks on the current page are read: to see more of them, set the game\'s page size to show them all.',
      'To tag an attack, pick a category in the <strong>Tag…</strong> menu on its row, for example <strong>[SNIPE] Snipe</strong>. The attack is renamed to <code>[SNIPE] old label</code>, one request per choice, so the tag is kept in the game and counts on every run and every device. The same menu offers <strong>Remove [SNIPE]</strong>. An attack can carry several tags. Only tagged rows are coloured.',
      'The <strong>Incoming Tagger</strong> line above the table counts the attacks, each tag and the attacks landing in your night bonus, which the script reads from the game\'s <strong>Settings</strong> page. Those attacks get a <strong>night bonus</strong> badge after their arrival time.',
      'Choose <strong>Sort by village, then arrival</strong> to group the attacks under a header row per village with each tag\'s count, in landing order, with the time since the previous attack on that village next to each arrival time. <strong>Game order</strong> puts the rows back.',
      'Open <strong>Settings</strong> under the line to <strong>Edit</strong> a category\'s name, colour or tag (then <strong>Save category</strong>), <strong>Delete</strong> it, <strong>Add category</strong> or restore the <strong>Default categories</strong>. A changed tag is used by the menus straight away; attacks with the old tag are not renamed.',
      'The game\'s own <strong>Ignore</strong>, <strong>Label</strong> and <strong>Request support</strong> buttons still work.',
    ],
    tests: [{ label: 'Try the mock page', href: 'test-site/incoming-tagger-test.html' }],
  },
  {
    id: 'relic-planner',
    name: 'Relic Planner',
    path: 'js/scripts/relic-planner/relic-planner.js',
    summary: 'Suggests where to equip your relics for one goal (Attack, Defence, Troops, Resources or Noble), so their buffs reach as many of your villages as possible, as tables on the relics page or drawn on the map. It counts each relic\'s range, stacks buffs only on the exact same stat and caps each stat at 20% per village.',
    where: 'Relics page (Inventory tab), or the map.',
    effect: 'Reads the relics page, your relic slots and your village list (two requests) and shows a plan. On a change\'s link, it opens the game\'s own confirmation to equip or remove one relic; nothing changes until you confirm.',
    risk: 'changes',
    stage: 'alpha',
    steps: [
      'Open the relics page and click the quickbar link. From any other page, the link takes you to the relics page first; click it again there. On the map, the link shows the plan on the map instead.',
      'Choose a <strong>Goal</strong>. Its units (or buildings or resources) are listed in priority order: use <strong>▲</strong> and <strong>▼</strong> to reorder them and untick any you don\'t care about.',
      'Choose <strong>Villages</strong>: <strong>All villages</strong>, <strong>Active group</strong> (the group selected in the game), or <strong>Coordinates</strong> to plan only for the villages you paste (coordinates that aren\'t yours are ignored). Relics can still go in any of your villages.',
      'Pick a <strong>Strategy</strong> (<strong>Max total benefit</strong>, <strong>Max coverage</strong> or <strong>Greedy (fill one village first)</strong>) and a <strong>Scoring</strong> (<strong>Balanced</strong> lifts the weakest unit first, <strong>Weights</strong> lets you set a weight per unit, <strong>Strict priority</strong> follows the order). The plan may move relics you have equipped; tick <strong>Keep equipped relics</strong> to leave them in place.',
      'Choose <strong>Plan</strong>. The table lists each relic with its village and whether to <strong>Keep</strong>, <strong>Move</strong> or <strong>Equip</strong> it, the target villages it covers and its buffs. Relics under <strong>Remove first</strong> come off first. Tick <strong>Debug</strong> to see how many villages each buff raises and where the 20% cap cuts it short. Your choices are saved for this world in this browser.',
      'On the map, choose <strong>Plan</strong> the same way: each suggested village gets a number and its range is shaded in the relic\'s colour (darker where ranges overlap); relics staying put are grey. In the list, each village links to the village and ⌖ centres the map on it.',
      'To make a change, choose <strong>Open ↗</strong>: the relics page of that village opens in a new tab. Click the quickbar link there and confirm in the game\'s box. If the village holds another relic, the first click removes it (after you confirm) and the next click equips the new one. Don\'t follow a suggestion for a village you conquered recently: a relic there stays inactive until its loyalty is back at 100.',
    ],
    tests: [{ label: 'Try the mock relics page', href: 'test-site/relic-planner-test.html' }],
  },
  {
    id: 'village-renamer',
    name: 'Village Renamer',
    path: 'js/scripts/village-renamer/village-renamer.js',
    summary: 'Renames the villages on your overview page to one name or a list of unique names, optionally numbered. Preview first, then confirm; optional local backups let you restore the old names.',
    where: 'Village overview.',
    effect: 'Changes many village names in the game.',
    risk: 'changes',
    stage: 'alpha',
    steps: [
      'Open your village overview and click the quickbar link. From any other page, the link takes you to the overview first; click it again there.',
      'Choose a naming mode: <strong>One name for every village</strong> or <strong>Unique names</strong> (one name per line). <strong>Add number prefix</strong> is on by default and adds a four-digit number, for example <code>0001 Name</code>; turn it off to use the names as they are.',
      'Check the preview. Villages that already match are skipped; select <strong>Show skipped</strong> to see them, or <strong>Force rename everything</strong> to rename them anyway.',
      'Optional: enter a backup name and choose <strong>Save names locally</strong>, so you can restore the current names later in this browser.',
      'Choose <strong>Rename villages</strong> and confirm. Villages are renamed one at a time; <strong>Stop after current request</strong> stops the run, and it also stops by itself on an error.',
      'Reload the overview to check the result. To undo, pick a backup under <strong>Saved backups</strong>, choose <strong>Preview restore</strong>, then <strong>Restore names</strong>.',
      'Only the villages on the current overview page are included: for more villages, open the next page and run it again.',
    ],
    tests: [{ label: 'Try the mock overview', href: 'test-site/village-renamer-test.html' }],
  },
  {
    id: 'nukes-to-clear',
    name: 'Nukes to Clear',
    path: 'js/scripts/nukes-to-clear/nukes-to-clear.js',
    summary: 'Counts how many nukes a village can withstand before it is cleared: your own village from its troops (own and support), or an enemy village from a scout report. It repeats the same nuke against the survivors, with the wall its rams leave, using a battle formula fitted to the game\'s simulator.',
    where: 'Village overview (your village), or a scout or battle report (enemy village).',
    effect: 'Only reads the page and the world\'s unit stats and settings (cached for 7 days) and shows the count.',
    risk: 'safe',
    stage: 'alpha',
    steps: [
      'For your own village: open its village overview, with the <strong>Units</strong> widget showing, and click the quickbar link. From any other page, the link takes you to the village overview first; click it again there.',
      'For an enemy village: open a scout report that shows the defending troops (and the buildings, for the wall) and click the quickbar link. On a battle report, the troops lost in that battle are taken off.',
      'Check the <strong>Wall</strong> level (it is filled in from the page; if the report did not scout the buildings it starts at 20 as an estimate, so enter the real level if you know it) and the <strong>Nuke</strong>: 6000 Axe, 3000 LC and 300 Ram to start with. Tick <strong>Boost wall</strong> to count as if the wall were rebuilt to 20 before every nuke. Tick <strong>Night bonus</strong> (only on worlds that have one) to count every nuke as landing in it. The <strong>Defence buffs</strong> (<strong>Wall effectiveness</strong> and each unit\'s defence) are filled in from the village\'s Active effects or the report\'s Buffs row; enter a <strong>Flag</strong> yourself. Set <strong>Luck</strong> (−25% to +25%) for every nuke; −25 is the worst case. <strong>Morale</strong> starts at the report\'s morale (100% on your own village) and can be changed.',
      'The list shows each nuke in turn: a lost nuke with the share of the defenders it kills and the wall before and after, then the nuke that clears the village. The line above it says which nuke that is. Tick <strong>Verbose</strong> for a table with the troops by type: what each nuke lost, the defence left and the wall.',
      'Change any number and the count updates. Choose <strong>Save nuke</strong> to keep your nuke for this world in this browser.',
      'Not counted: attack buffs on your nuke, smithy tech and building defence against siege. Paladin skills, items and relics count only through the unit buffs the page shows.',
    ],
    tests: [{ label: 'Try the mock pages', href: 'test-site/nukes-to-clear-test.html' }],
  },
];

export function quickbarCode(scriptUrl) {
  return `javascript:$.getScript('${scriptUrl}');`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

async function copyText(window, text, field) {
  try {
    await window.navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    try {
      return window.document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

export async function readVersion(fetcher, url) {
  try {
    const response = await fetcher(url, { cache: 'no-cache' });
    if (!response.ok) return null;
    return (await response.text()).match(/^\/\/ Version: (\S+)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

// stable/index.json: `{ <id>: { latest, approved } }`, or null when it can't be read (no releases, local build).
export async function readStableIndex(fetcher, url) {
  try {
    const response = await fetcher(url, { cache: 'no-cache' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

// The fixed URL of a script's stable release (stable/<id>/<id>.js: the approved version, or the newest release
// while none is approved), so a stable quickbar code never has to change. Null when the script has no release.
export function stableLink(id, entry, base) {
  if (!entry?.stable) return null;
  const note = entry.stable === entry.approved ? 'approved' : 'not approved yet';
  return { href: new URL(`stable/${id}/${id}.js`, base).href, text: `Stable ${entry.stable}, ${note}`, version: entry.stable, note };
}

export const CHANNELS = ['stable', 'latest'];
const CHANNEL_KEY = 'tw-scripts-channel';

function readChannel(window) {
  try {
    const saved = window.localStorage?.getItem(CHANNEL_KEY);
    return CHANNELS.includes(saved) ? saved : 'stable';
  } catch {
    return 'stable';
  }
}

function saveChannel(window, channel) {
  try {
    window.localStorage?.setItem(CHANNEL_KEY, channel);
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded.
  }
}

// What a card's quickbar code loads on `channel`, with the label shown above it. A script with no release
// falls back to its latest build on the stable channel.
export function quickbarTarget(script, channel, entry, base) {
  const latest = new URL(script.path, base).href;
  if (channel === 'latest') return { url: latest, label: 'Quickbar code: bleeding edge (latest code, not approved)' };
  const stable = stableLink(script.id, entry, base);
  if (!stable) return { url: latest, label: 'Quickbar code: latest code (no stable release yet)' };
  return { url: stable.href, label: `Quickbar code: stable (now ${stable.version}, ${stable.note})` };
}

export function renderLanding(window, { scripts = SCRIPTS, fetcher = window.fetch?.bind(window) } = {}) {
  const document = window.document;
  const list = document.getElementById('scripts');
  const base = new URL('./', window.location.href);
  let channel = readChannel(window);
  let index = null;
  const toggle = document.createElement('fieldset');
  toggle.className = 'channel';
  toggle.innerHTML = `<legend>Quickbar codes</legend>${[['stable', 'Stable', 'approved or released versions; they change only with a new release'], ['latest', 'Bleeding edge', 'the latest code, changes with every update and is not approved']]
    .map(([value, name, note]) => `<label><input type="radio" name="channel" value="${value}"${value === channel ? ' checked' : ''}> <strong>${name}</strong>: ${note}</label>`).join('')}`;
  list.before(toggle);
  list.innerHTML = scripts.map((script) => {
    const url = new URL(script.path, base).href;
    return `
    <article class="script" id="${escapeHtml(script.id)}">
      <header>
        <h2>${escapeHtml(script.name)}</h2>
        ${script.stage ? `<span class="badge badge-stage">${escapeHtml(script.stage[0].toUpperCase() + script.stage.slice(1))}</span>` : ''}
        <span class="badge badge-${script.risk}">${script.risk === 'changes' ? 'Changes the game' : 'Does not change the game'}</span>
        <span class="version" data-stable>Stable …</span>
      </header>
      <p>${escapeHtml(script.summary)}</p>
      <dl>
        <dt>Where</dt><dd>${escapeHtml(script.where)}</dd>
        <dt>Effect</dt><dd>${escapeHtml(script.effect)}</dd>
      </dl>
      ${script.steps?.length ? `<details class="steps"><summary>How to use</summary><ol>${script.steps.map((step) => `<li>${step}</li>`).join('')}</ol></details>` : ''}
      <label class="code-label" for="code-${escapeHtml(script.id)}">Quickbar code: loading…</label>
      <div class="code">
        <input id="code-${escapeHtml(script.id)}" readonly value="">
        <button type="button" data-copy>Copy</button>
      </div>
      <p class="copy-status" role="status" aria-live="polite"></p>
      <p class="links">${script.tests.map((link) => `<a href="${escapeHtml(new URL(link.href, base).href)}">${escapeHtml(link.label)}</a>`).join(' · ')} · <a href="${escapeHtml(url)}" data-latest>Latest code</a></p>
    </article>`;
  }).join('');

  // Sets every card's quickbar code and label for the current channel.
  const apply = () => {
    for (const script of scripts) {
      const card = document.getElementById(script.id);
      const target = quickbarTarget(script, channel, index?.[script.id], base);
      card.querySelector('input').value = quickbarCode(target.url);
      card.querySelector('.code-label').textContent = target.label;
      card.querySelector('.copy-status').textContent = '';
    }
  };
  for (const radio of toggle.querySelectorAll('input')) {
    radio.addEventListener('change', () => {
      channel = radio.value;
      saveChannel(window, channel);
      apply();
    });
  }

  const pending = [];
  for (const script of scripts) {
    const card = document.getElementById(script.id);
    const field = card.querySelector('input');
    const status = card.querySelector('.copy-status');
    card.querySelector('[data-copy]').addEventListener('click', async () => {
      if (!field.value) {
        status.textContent = 'Still loading: try again in a moment.';
        return;
      }
      status.textContent = (await copyText(window, field.value, field)) ? 'Copied. Paste it as the target URL of a new quickbar link.' : 'Copy failed: select the code and copy it manually.';
    });
    field.addEventListener('focus', () => field.select());
    if (fetcher) {
      pending.push(readVersion(fetcher, new URL(script.path, base).href).then((version) => {
        card.querySelector('[data-latest]').textContent = version ? `Latest code (${version})` : 'Latest code';
      }));
    }
  }
  const stable = fetcher ? readStableIndex(fetcher, new URL('stable/index.json', base).href) : Promise.resolve(null);
  pending.push(stable.then((loaded) => {
    index = loaded;
    apply();
    for (const script of scripts) {
      const slot = document.getElementById(script.id).querySelector('[data-stable]');
      const link = stableLink(script.id, index?.[script.id], base);
      if (!link) {
        slot.textContent = 'No release yet';
        continue;
      }
      const anchor = document.createElement('a');
      anchor.href = link.href;
      anchor.textContent = link.text;
      slot.replaceChildren(anchor);
    }
  }));
  return Promise.all(pending);
}
