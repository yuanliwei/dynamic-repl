import { test } from 'node:test'
import { deepStrictEqual, strictEqual } from 'node:assert'
import { addReturnToLastExpression, runInContextWithWrapper, startReplDebugServer } from './lib.js'
import { createContext } from 'node:vm'

test('addReturnToLastExpression', async () => {
    // node --test-name-pattern="^addReturnToLastExpression$" src/lib.test.js
    strictEqual(addReturnToLastExpression(`(async()=>{
        const a = 1;
        a + 2
        })()`).replace(/[\s\r\n]+/g, ' '), `(async () => { const a = 1; return a + 2; })();`)
    strictEqual(addReturnToLastExpression(`
        1+2
        `).replace(/[\s\r\n]+/g, ' '), ` 1+2 `)
    strictEqual(addReturnToLastExpression(`
          ({
                a:12,
                b:12,
            });
        `).replace(/[\s\r\n]+/g, ' '), ` ({ a:12, b:12, }); `)

    // 补充测试用例

    // 基本表达式
    strictEqual(addReturnToLastExpression('5').replace(/[\s\r\n]+/g, ' '), '5')
    strictEqual(addReturnToLastExpression('true').replace(/[\s\r\n]+/g, ' '), 'true')
    strictEqual(addReturnToLastExpression('null').replace(/[\s\r\n]+/g, ' '), 'null')
    strictEqual(addReturnToLastExpression('undefined').replace(/[\s\r\n]+/g, ' '), 'undefined')
    strictEqual(addReturnToLastExpression('"hello"').replace(/[\s\r\n]+/g, ' '), '"hello"')

    // 数组表达式
    strictEqual(addReturnToLastExpression('[1, 2, 3]').replace(/[\s\r\n]+/g, ' '), '[1, 2, 3]')
    strictEqual(addReturnToLastExpression(`
        [1, 2,
         3, 4]
    `).replace(/[\s\r\n]+/g, ' '), ' [1, 2, 3, 4] ')

    // 函数调用
    strictEqual(addReturnToLastExpression('Math.max(1, 2)').replace(/[\s\r\n]+/g, ' '), 'Math.max(1, 2)')
    strictEqual(addReturnToLastExpression('console.log("test")').replace(/[\s\r\n]+/g, ' '), 'console.log("test")')

    // 运算表达式
    strictEqual(addReturnToLastExpression('a + b').replace(/[\s\r\n]+/g, ' '), 'a + b')
    strictEqual(addReturnToLastExpression('x * y + z').replace(/[\s\r\n]+/g, ' '), 'x * y + z')
    strictEqual(addReturnToLastExpression('!condition').replace(/[\s\r\n]+/g, ' '), '!condition')

    // 对象访问
    strictEqual(addReturnToLastExpression('obj.property').replace(/[\s\r\n]+/g, ' '), 'obj.property')
    strictEqual(addReturnToLastExpression('arr[0]').replace(/[\s\r\n]+/g, ' '), 'arr[0]')
    strictEqual(addReturnToLastExpression('obj["key"]').replace(/[\s\r\n]+/g, ' '), 'obj["key"]')

    // 复杂对象
    strictEqual(addReturnToLastExpression(`
        ({
            name: "test",
            value: 42,
            nested: {
                a: 1,
                b: 2
            }
        })
    `).replace(/[\s\r\n]+/g, ' '), ' ({ name: "test", value: 42, nested: { a: 1, b: 2 } }) ')

    // 带分号的表达式
    strictEqual(addReturnToLastExpression('1 + 2;').replace(/[\s\r\n]+/g, ' '), '1 + 2;')
    strictEqual(addReturnToLastExpression('functionCall();').replace(/[\s\r\n]+/g, ' '), 'functionCall();')

    // 多行语句
    strictEqual(addReturnToLastExpression(`
        let x = 1;
        let y = 2;
        x + y
    `).replace(/[\s\r\n]+/g, ' '), 'let x = 1; let y = 2; return x + y;')

    // 条件表达式
    strictEqual(addReturnToLastExpression('a > b ? a : b').replace(/[\s\r\n]+/g, ' '), 'a > b ? a : b')

    // 逻辑表达式
    strictEqual(addReturnToLastExpression('a && b').replace(/[\s\r\n]+/g, ' '), 'a && b')
    strictEqual(addReturnToLastExpression('a || b').replace(/[\s\r\n]+/g, ' '), 'a || b')

    // 比较表达式
    strictEqual(addReturnToLastExpression('a === b').replace(/[\s\r\n]+/g, ' '), 'a === b')
    strictEqual(addReturnToLastExpression('a !== b').replace(/[\s\r\n]+/g, ' '), 'a !== b')

    // 模板字符串
    strictEqual(addReturnToLastExpression('`hello ${name}`').replace(/[\s\r\n]+/g, ' '), '`hello ${name}`')

    // 正则表达式
    strictEqual(addReturnToLastExpression('/test/g').replace(/[\s\r\n]+/g, ' '), '/test/g')

    // 空字符串和空白
    strictEqual(addReturnToLastExpression('').replace(/[\s\r\n]+/g, ' '), '')
    strictEqual(addReturnToLastExpression('   '), '   ')

    // 已包含return的代码（不应重复添加）
    strictEqual(addReturnToLastExpression('return 42').replace(/[\s\r\n]+/g, ' '), 'return 42')
    strictEqual(addReturnToLastExpression('return obj').replace(/[\s\r\n]+/g, ' '), 'return obj')

    // 函数表达式
    strictEqual(addReturnToLastExpression('function b() { return 1; }').replace(/[\s\r\n]+/g, ' '), 'function b() { return 1; }')

    // 箭头函数
    strictEqual(addReturnToLastExpression('() => 42').replace(/[\s\r\n]+/g, ' '), '() => 42')
    strictEqual(addReturnToLastExpression('(x) => x * 2').replace(/[\s\r\n]+/g, ' '), '(x) => x * 2')

    // 类表达式
    strictEqual(addReturnToLastExpression('class A { method() {} }').replace(/[\s\r\n]+/g, ' '), 'class A { method() {} }')
    strictEqual(addReturnToLastExpression(`(async () => {\n  const describeInstancesRequest = new Ecs20140526.DescribeInstancesRequest({
        regionId: "cn-beijing",
    })
    const runtime = new Util.RuntimeOptions()
    const response = await client.describeInstancesWithOptions(describeInstancesRequest, runtime)
    return response
    \n})();
`).replace(/[\s\r\n]+/g, ' '), '(async () => { const describeInstancesRequest = new Ecs20140526.DescribeInstancesRequest({ regionId: "cn-beijing", }) const runtime = new Util.RuntimeOptions() const response = await client.describeInstancesWithOptions(describeInstancesRequest, runtime) return response })(); ')
})

test('runInContextWithWrapper-809a5fdb', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-809a5fdb$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), '123')
    deepStrictEqual(ret, 123)
})

test('runInContextWithWrapper-7eb056e6', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-7eb056e6$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), '"123"')
    deepStrictEqual(ret, '123')
})

test('runInContextWithWrapper-8cf0332b', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-8cf0332b$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), `
    let a = 9
    b = a * 9
    b
    `)
    deepStrictEqual(ret, 81)
})

test('runInContextWithWrapper-d06b5c4b', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-d06b5c4b$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), `
    let a = 9
    b = a * 9
    `)
    deepStrictEqual(ret, 81)
})

test('runInContextWithWrapper-6a2d3765', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-6a2d3765$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), `
    let a = 9
    let b = a * 9
    `)
    deepStrictEqual(ret, 81)
})

test('runInContextWithWrapper-4e0a984e', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-4e0a984e$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), `
    let a = 9
    let b = a * 9
    return b
    `)
    deepStrictEqual(ret, 81)
})

test('runInContextWithWrapper-6294ed7b', async () => {
    // node --test-name-pattern="^runInContextWithWrapper-6294ed7b$" src/lib.test.js
    let ret = await runInContextWithWrapper(createContext({}), `
    let a = 9
    let b = a * 9
    if(b > 80){
        return b
    } else {
        return a
    }
    `)
    deepStrictEqual(ret, 81)
})

let b = 9
test('context-repl', { skip: false }, async () => {
    // node --test-name-pattern="^context-repl$" src/lib.test.js
    let a = 90
    let ret = await startReplDebugServer({}, p => eval(p))
    console.info('return', ret)
})