import test from 'node:test';
import { long } from './testcrew.js';

test('Balance: eine Sendung mit 6 Rubriken ist auf „normal“ zu schaffen', () => long(6, 'normal', 0.85));
