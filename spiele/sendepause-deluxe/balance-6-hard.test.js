import test from 'node:test';
import { long } from './testcrew.js';

test('Balance: eine Sendung mit 6 Rubriken ist auf „hard“ zu schaffen', () => long(6, 'hard', 0.65));
