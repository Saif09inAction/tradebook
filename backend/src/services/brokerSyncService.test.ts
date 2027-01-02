import test from 'node:test';
import assert from 'node:assert/strict';
import { pairBrokerFills, type RawBrokerFill } from './brokerSyncService.js';

test('pairBrokerFills matches BUY and SELL intraday round-trip accurately', () => {
  const fills: RawBrokerFill[] = [
    {
      fillId: 'f1',
      symbol: 'RELIANCE',
      exchange: 'NSE',
      segment: 'Intraday',
      side: 'BUY',
      quantity: 50,
      price: 1200,
      tradeDate: '2027-01-02',
      tradeTime: '09:30',
    },
    {
      fillId: 'f2',
      symbol: 'RELIANCE',
      exchange: 'NSE',
      segment: 'Intraday',
      side: 'SELL',
      quantity: 50,
      price: 1220,
      tradeDate: '2027-01-02',
      tradeTime: '11:00',
    },
  ];

  const paired = pairBrokerFills(fills);
  assert.equal(paired.length, 1);
  assert.equal(paired[0].side, 'BUY');
  assert.equal(paired[0].quantity, 50);
  assert.equal(paired[0].entryPrice, 1200);
  assert.equal(paired[0].exitPrice, 1220);
  assert.equal(paired[0].entryTime, '09:30');
  assert.equal(paired[0].exitTime, '11:00');
});

test('pairBrokerFills handles partial exits and leaves remainder as Open trade', () => {
  const fills: RawBrokerFill[] = [
    {
      fillId: 'b1',
      symbol: 'INFY',
      exchange: 'NSE',
      segment: 'Intraday',
      side: 'BUY',
      quantity: 100,
      price: 1500,
      tradeDate: '2027-01-02',
      tradeTime: '10:00',
    },
    {
      fillId: 's1',
      symbol: 'INFY',
      exchange: 'NSE',
      segment: 'Intraday',
      side: 'SELL',
      quantity: 60,
      price: 1525,
      tradeDate: '2027-01-02',
      tradeTime: '10:45',
    },
  ];

  const paired = pairBrokerFills(fills);
  assert.equal(paired.length, 2);
  assert.equal(paired[0].quantity, 60);
  assert.equal(paired[0].exitPrice, 1525);
  assert.equal(paired[1].quantity, 40);
  assert.equal(paired[1].exitPrice, null);
});
