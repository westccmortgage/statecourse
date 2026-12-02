// Instructor intro video slot for the current PE unit: at most five minutes, captions in the
// player, the key-point call-outs and the transcript as text beside it. With no released video
// the slot says so in one line and the unit carries on with the reading.
export function installPeVideo({ root, role, courseId, api, doc = document }) {
  const el = (tag, props = {}, ...children) => { const node = doc.createElement(tag); Object.assign(node, props); node.append(...children); return node; };
  const cache = new Map();
  let unitId = null, generation = 0;

  function render(video) {
    if (!video) { root.replaceChildren(); return; }
    const heading = el('h3', { textContent: 'Instructor introduction' });
    if (!video.released) {
      root.replaceChildren(heading, el('p', { className: 'hint', textContent: role === 'instructor'
        ? `No video is shown for this unit (${video.withheld.replaceAll('_', ' ')}). Videos are released through the Course video page.`
        : 'The introduction video for this unit is not available yet. Start with the reading below.' }));
      return;
    }
    const frame = el('iframe', { src: video.iframeUrl, title: `Unit ${video.unitId} instructor introduction`, allow: 'encrypted-media; picture-in-picture; fullscreen', loading: 'lazy', referrerPolicy: 'no-referrer' });
    frame.setAttribute('allowfullscreen', '');
    const minutes = `${Math.floor(video.durationSeconds / 60)}:${String(Math.round(video.durationSeconds % 60)).padStart(2, '0')}`;
    root.replaceChildren(heading,
      el('p', { className: 'hint', textContent: `${minutes} min. Captions are available in the player. Watching is optional support for the reading; it is not counted as completion.` }),
      el('div', { className: 'video-frame' }, frame),
      el('div', { className: 'video-callouts' }, el('h4', { textContent: 'Key points' }), el('ul', {}, ...video.callouts.map(text => el('li', { textContent: text })))),
      el('details', {}, el('summary', { textContent: 'Transcript' }), el('pre', { textContent: video.transcript })));
  }

  async function load(next) {
    const epoch = ++generation;
    if (cache.has(next) && Date.parse(cache.get(next).expiresAt || 0) > Date.now() + 30000) { render(cache.get(next)); return; }
    if (!cache.has(next)) render(null);
    try {
      const video = await api({ operation: 'unit-video', courseId, unitId: next });
      if (epoch !== generation) return;
      cache.set(next, video); render(video);
    } catch {
      if (epoch === generation) render({ unitId: next, released: false, withheld: 'unavailable' });
    }
  }

  return {
    refresh: async () => {},
    setUnit(next) { if (next === unitId) return; unitId = next; load(next); },
    clear() { generation++; unitId = null; cache.clear(); root.replaceChildren(); },
  };
}
