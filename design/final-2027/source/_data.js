    const JOBS = [
      { id: 'j1', t: 'Bære sofa ned fra 3. etasje', c: 'flytting', cn: 'Flytting', a: 'Stampesletta', w: 'søn 27. des', p: 'ca. 450 kr', n: 450, img: '@p:sofa', imgs: 3, off: 2, haste: true, day: 'helg', who: 'Kari H.' },
      { id: 'j2', t: 'Mate katten mens vi er bortreist', c: 'dyrepass', cn: 'Dyrepass', a: 'Nordre Ål', w: '28.–31. des', p: 'ca. 600 kr', n: 600, img: '@p:hund', imgs: 2, off: 1, day: 'uke', who: 'Thea L.' },
      { id: 'j3', t: 'Male en vegg på soverommet', c: 'maling', cn: 'Maling', a: 'Nordre Ål', w: 'lør 2. jan', p: 'ca. 800 kr', n: 800, img: '@p:montering', imgs: 1, off: 0, day: 'helg', who: 'Arne B.' },
      { id: 'j4', t: 'Måke oppkjørselen før kl. 8', c: 'snomaking', cn: 'Snømåking', a: 'Nordre Ål', w: 'lør 26. des', p: 'ca. 300 kr', n: 300, img: '@p:snomaking', imgs: 1, off: 3, haste: true, day: 'helg', who: 'Kari H.' },
      { id: 'j5', t: 'Montere IKEA-skap', c: 'montering', cn: 'Montering', a: 'Nordre Ål', w: 'i dag etter 16', p: 'ca. 500 kr', n: 500, img: '@p:montering', imgs: 2, off: 1, day: 'idag', jobb: true, who: 'Arne B.' },
      { id: 'j6', t: 'Rydde snø ved barnehagen', c: 'snomaking', cn: 'Dugnad', a: 'Sentrum', w: 'søn 27. des', p: 'Dugnad', n: 0, img: '@p:dugnad', imgs: 1, off: 6, day: 'helg', who: 'Nora S.' },
      { id: 'j7', t: 'Leksehjelp i matte, 9. trinn', c: 'leksehjelp', cn: 'Leksehjelp', a: 'Stampesletta', w: 'tir 29. des', p: 'ca. 200 kr/t', n: 200, img: '', imgs: 0, off: 0, day: 'uke', jobb: true, who: 'Grete N.' },
      { id: 'j8', t: 'Koble opp skriver og wifi', c: 'data', cn: 'Datahjelp', a: 'Stampesletta', w: 'tir 29. des', p: 'ca. 350 kr', n: 350, img: '@p:datahjelp', imgs: 1, off: 2, day: 'uke', jobb: true, who: 'Erik M.' },
      { id: 'j9', t: 'Lufte hund i lunsjen', c: 'dyrepass', cn: 'Dyrepass', a: 'Vingrom', w: 'i dag 12:00', p: 'ca. 150 kr', n: 150, img: '@p:hund', imgs: 1, off: 2, haste: true, day: 'idag', who: 'Nora S.' },
      { id: 'j10', t: 'Bære inn ved til boden', c: 'ved', cn: 'Ved og fyring', a: 'Fåberg', w: 'i morgen', p: 'ca. 300 kr', n: 300, img: '@p:ved', imgs: 2, off: 0, day: 'uke', who: 'Grete N.' },
      { id: 'j11', t: 'Handle til eldre nabo', c: 'handling', cn: 'Handling', a: 'Søre Ål', w: 'i dag', p: 'ca. 200 kr', n: 200, img: '@p:handling', imgs: 1, off: 1, haste: true, day: 'idag', who: 'Grete N.' },
      { id: 'j12', t: 'Hente juletre og kjøre det hjem', c: 'transport', cn: 'Transport', a: 'Vingrom', w: 'lør 26. des', p: 'ca. 250 kr', n: 250, img: '@p:tilhenger', imgs: 1, off: 0, day: 'helg', who: 'Ola B.' }
    ];
    const HELPERS = [
      { id: 'h1', n: 'Jonas Lie', s: 'Snømåking og strøing', c: 'snomaking', a: 'Søre Ål', p: 'fra 300 kr', r: '4,9', j: 23, img: '@a:jonas' },
      { id: 'h2', n: 'Sander Berg', s: 'Hjelp med PC og mobil', c: 'data', a: 'Sentrum', p: 'fra 250 kr', r: '5,0', j: 12, img: '@p:sander' },
      { id: 'h3', n: 'Nora Sand', s: 'Hundelufting og kattepass', c: 'dyrepass', a: 'Vingrom', p: 'etter avtale', r: '4,7', j: 21, img: '@a:nora' },
      { id: 'h4', n: 'Thea Lund', s: 'Plenklipp og hekkeklipp', c: 'hage', a: 'Nordre Ål', p: 'fra 300 kr', r: '4,8', j: 12, img: '@a:thea' },
      { id: 'h5', n: 'Erik Moen', s: 'Montering av møbler og hyller', c: 'montering', a: 'Fåberg', p: 'fra 350 kr', r: '4,8', j: 17, img: '@a:erik' }
    ];
