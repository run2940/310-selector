(() => {
  const mount = document.getElementById('economic-calendar-banner');
  if (!mount) return;

  const calendarUrl = 'https://run2940.github.io/310us-economic-calendar/';
  const storageKey = '310-economic-calendar-v1';
  const second = 1000;
  const refreshInterval = 30 * 60 * second;
  const dateFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short',
  });

  const title = mount.querySelector('.calendar-banner-event');
  const countdown = mount.querySelector('.calendar-banner-days');
  const eventList = mount.querySelector('.calendar-banner-events');

  let cached;
  try {
    cached = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The banner still works when storage is unavailable.
  }
  let events = [];
  let renderedNext;
  let lastAttempt = 0;
  let loading = false;
  let timer;
  const listeners = new AbortController();

  function setEvents(items) {
    events = items.flatMap(event => {
      if (!event || typeof event.title !== 'string' || !event.title.trim()
          || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)
          || !/^\d{2}:\d{2}$/.test(event.time)) return [];
      const at = Date.parse(`${event.date}T${event.time}:00+08:00`);
      return Number.isFinite(at) ? [{ ...event, at }] : [];
    }).sort((a, b) => a.at - b.at);
  }

  if (Array.isArray(cached?.events)) {
    setEvents(cached.events);
    if (Number.isFinite(cached.fetchedAt) && cached.fetchedAt <= Date.now()) {
      lastAttempt = cached.fetchedAt;
    }
  }

  function formatCountdown(remainingMs) {
    const seconds = Math.ceil(remainingMs / second);
    const days = Math.floor(seconds / 86400);
    const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    return `倒數 ${days ? `${days} 天 ` : ''}${clock}`;
  }

  function renderDay(next, now) {
    const dayEvents = next ? events.filter(event => event.date === next.date) : [];
    title.textContent = next
      ? `${dateFormat.format(next.at)}（台灣時間） · 共 ${dayEvents.length} 項`
      : '查看最新公布時程';
    const rows = dayEvents.map(event => {
      const row = document.createElement('span');
      row.className = 'calendar-banner-row';
      row.setAttribute('role', 'listitem');
      const published = event.at <= now;
      row.classList.toggle('is-published', published);
      row.classList.toggle('is-next', event.at === next.at);

      const time = document.createElement('strong');
      time.textContent = event.time;
      const description = document.createElement('span');
      description.textContent = [
        `${event.star ? '★ ' : ''}${event.title}`,
        event.session,
        event.estimated ? '預估日期' : '',
        published ? '已公布' : '',
      ].filter(Boolean).join(' · ');
      row.append(time, description);
      return row;
    });
    eventList.replaceChildren(...rows);
    eventList.hidden = !next;
  }

  function update() {
    clearTimeout(timer);
    if (!mount.isConnected) {
      listeners.abort();
      return;
    }
    const now = Date.now();
    const next = events.find(event => event.at > now);
    if (next !== renderedNext) {
      renderDay(next, now);
      renderedNext = next;
    }

    const countdownText = next ? formatCountdown(next.at - now) : '';
    if (countdown.textContent !== countdownText) countdown.textContent = countdownText;
    countdown.hidden = !next;
    if (!loading && now - lastAttempt >= refreshInterval) {
      lastAttempt = now;
      loading = true;
      refresh();
    }
    const nextTick = next ? now + ((next.at - now) % second || second) : Infinity;
    const nextRefresh = loading ? Infinity : lastAttempt + refreshInterval;
    const nextWake = Math.min(nextTick, nextRefresh);
    if (Number.isFinite(nextWake)) timer = setTimeout(update, nextWake - now);
  }

  async function refresh() {
    try {
      const response = await fetch(new URL('data.json', calendarUrl), {
        cache: 'no-cache',
        priority: 'low',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (!Array.isArray(payload.events)) return;
      setEvents(payload.events);
      lastAttempt = Date.now();
      localStorage.setItem(storageKey, JSON.stringify({ fetchedAt: lastAttempt, events: payload.events }));
    } catch {
      // Keep the last available events and the calendar link.
    } finally {
      loading = false;
      update();
    }
  }

  document.addEventListener('visibilitychange', update, { signal: listeners.signal });
  update();
})();
