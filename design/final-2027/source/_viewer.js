    const mkViewer = (self, S, VI, title, by) => ({
      sView: S.view >= 0, viewN: (S.view + 1) + ' av ' + VI.length, viewT: title, viewBy: by, viewMulti: VI.length > 1, closeView: () => self.setState({ view: -1, zoom: false }),
      carC: 'xcar' + (S.zoom ? ' lock' : ''), zoomHint: S.zoom ? 'Dobbelttrykk for å zoome ut' : (VI.length > 1 ? 'Dobbelttrykk for å zoome · sveip for flere' : 'Dobbelttrykk for å zoome'),
      onView: (e) => { if (S.zoom) return; const i = Math.round(e.target.scrollLeft / e.target.clientWidth); if (i !== S.view) self.setState({ view: i }); },
      vslides: VI.map((im, i) => ({ st: 'background-image: url(' + im + ')', c: i === S.view && S.zoom ? 'z' : '', tc: i === S.view ? 'on' : '', a: 'Vis bilde ' + (i + 1),
        zoom: (e) => { const z = !S.zoom; const d = e && e.currentTarget; self.setState({ zoom: z }, () => { if (z && d) { d.scrollLeft = (d.scrollWidth - d.clientWidth) / 2; d.scrollTop = (d.scrollHeight - d.clientHeight) / 2; } }); },
        go: () => { self.setState({ view: i, zoom: false }); const c = document.querySelector('.xview .xcar'); if (c) c.scrollTo({ left: i * c.clientWidth, behavior: 'smooth' }); } }))
    });
    const openView = (self, i) => self.setState({ view: i, zoom: false }, () => { const c = document.querySelector('.xview .xcar'); if (c) c.scrollLeft = i * c.clientWidth; });
