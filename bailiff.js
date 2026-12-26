import { readFileSync } from 'node:fs';
import { createBailiff } from './lib/bailiff.js';

const KEY_FILE = '/home/sprite/bailiff.key';
const readKey = () => { try { return readFileSync(KEY_FILE, 'utf8').trim() || null; } catch { return null; } };

createBailiff({ readKey, main: 'court-main' }).listen(8080, () => console.log('The bailiff is on duty.'));
