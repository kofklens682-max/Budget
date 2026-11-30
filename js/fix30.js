'use strict';
/* fix30 (30 Nov 2026, user): a student can pay by the lesson in some months and one price in others (set in the Teacher app).
   Teacher sends each month's way of paying ("pm" in teacher-roster); the amounts were already Teacher's own. Here the line under
   a group's name says so, instead of always "a month". */
{
  const _gm = groupMonth;
  groupMonth = function (g, ym) { // eslint-disable-line no-global-assign
    const r = _gm.apply(this, arguments); if (r && typeof r === 'object') r.ym = ym; return r;
  };
  const _fl = gFeeLine;
  gFeeLine = function (g, m) { // eslint-disable-line no-global-assign
    try {
      const R = typeof BR !== 'undefined' && BR.roster && BR.roster(), pm = R && R.pm;
      if (pm && m && m.teacher && m.n && m.ym) {
        const one = m.rows.filter((r) => r.s.tid && (pm[r.s.tid] || {})[m.ym]).length;
        if (one && one === m.rows.length) return m.expected ? ` · ${fmt(m.expected, m.cur)} this month · by the lesson` : ' · by the lesson';
        if (one) return _fl.apply(this, arguments) + ` · ${one} by the lesson`;
      }
    } catch (e) { /* the old line */ }
    return _fl.apply(this, arguments);
  };
}
