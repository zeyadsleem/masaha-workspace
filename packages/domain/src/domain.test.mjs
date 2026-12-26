import test from 'node:test';import assert from 'node:assert';
import{priceTime,deposit,overlaps,can,PLANS,sessionTotal}from'./index.mjs';
test('hour 20, day cap 60',()=>{assert.equal(priceTime(60),20);assert.equal(priceTime(120),40);assert.equal(priceTime(180),60);assert.equal(priceTime(300),60);assert.equal(priceTime(1500),80)});
test('deposit 20%',()=>assert.equal(deposit(240),48));
test('plans 300/450/700',()=>assert.deepEqual(PLANS.map(p=>p.price),[60,300,450,700]));
test('overlap',()=>{assert.equal(overlaps(0,60,30,90),true);assert.equal(overlaps(0,60,60,90),false)});
test('session total = time + products',()=>assert.equal(sessionTotal(40,[{price:30,qty:1},{price:15,qty:2}]),100));
test('RBAC manager vs employee',()=>{assert.equal(can('manager','expenses:write'),true);assert.equal(can('employee','expenses:read'),false);assert.equal(can('employee','sessions:write'),true);assert.equal(can('guest','sessions:write'),false)});
