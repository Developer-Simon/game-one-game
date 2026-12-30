import test from 'node:test';
import { long } from './testcrew.js';

test('Balance: eine Sendung mit 12 Rubriken ist auf „normal“ zu schaffen', () => long(12, 'normal', 0.85));
