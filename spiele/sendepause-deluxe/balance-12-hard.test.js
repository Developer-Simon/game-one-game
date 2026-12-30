import test from 'node:test';
import { long } from './testcrew.js';

test('Balance: eine Sendung mit 12 Rubriken ist auf „hard“ zu schaffen', () => long(12, 'hard', 0.65));
