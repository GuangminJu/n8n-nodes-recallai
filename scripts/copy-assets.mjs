import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const source = resolve('src/nodes/RecallAi/recallai.svg');
const destination = resolve('dist/nodes/RecallAi/recallai.svg');

mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
