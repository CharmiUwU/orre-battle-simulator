/* The simulator's data files (species.json, moves.json, ...) of a folder, in OrreData. */
'use strict';
const fs = require('fs'), path = require('path');
const OrreData = require('../../ui/js/logic/data.js');

function open(folder) {
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8')), files = { sets: read(path.join(__dirname, '../../own/sets.json')) };
  for (const kind of ['species', 'moves', 'items', 'abilities', 'learnsets']) files[kind] = read(path.join(folder, kind + '.json'));
  return OrreData.use(files);
}

module.exports = { open };
