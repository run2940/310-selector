(() => {
  const mount = document.getElementById('economic-calendar-banner');
  if (!mount) return;

  const calendarUrl = 'https://run2940.github.io/310us-economic-calendar/';
  const storageKey = '310-economic-calendar-v1';
  const taiwanOffset = 8 * 60 * 60 * 1000;
  const dayAt = now => new Date(now + taiwanOffset).toISOString().slice(0, 10);
  const dateFormat = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short',
  });

  const title = mount.querySelector('.calendar-banner-event');
  const countdown = mount.querySelector('.calendar-banner-days');
  const time = mount.querySelector('.calendar-banner-time');

  let cached;
  try {
    cached = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The banner still works when storage is unavailable.
  }
  let events = [];
  let attemptedDay = '';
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
    attemptedDay = cached.day;
  }

  function update() {
    clearTimeout(timer);
    if (!mount.isConnected) {
      listeners.abort();
      return;
    }
    const now = Date.now();
    const day = dayAt(now);
    const next = events.find(event => event.at > now);
    const eventTitle = next ? `${next.star ? '★ ' : ''}${next.title}` : '查看美國重要數據公布日曆';
    const eventTime = next ? [
      `${dateFormat.format(next.at)} ${next.time}（台灣時間）`,
      next.session,
      next.estimated ? '預估日期' : '',
    ].filter(Boolean).join(' · ') : '';
    if (title.textContent !== eventTitle) title.textContent = eventTitle;
    if (time.textContent !== eventTime) time.textContent = eventTime;
    time.hidden = !next;

    const midnight = Date.parse(`${day}T00:00:00+08:00`) + 86400000;
    const days = next ? (Date.parse(dayAt(next.at)) - Date.parse(day)) / 86400000 : 0;
    const countdownText = days === 0 ? '今天公布' : days === 1 ? '明天公布' : `還有 ${days} 天`;
    if (countdown.textContent !== countdownText) countdown.textContent = countdownText;
    countdown.hidden = !next;
    timer = setTimeout(update, Math.min(midnight, next?.at ?? midnight) - now);
    if (attemptedDay !== day && !loading) {
      attemptedDay = day;
      loading = true;
      refresh(day);
    }
  }

  async function refresh(day) {
    try {
      const response = await fetch(new URL('data.json', calendarUrl), {
        cache: 'no-cache',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (!Array.isArray(payload.events)) return;
      setEvents(payload.events);
      localStorage.setItem(storageKey, JSON.stringify({ day, events: payload.events }));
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
