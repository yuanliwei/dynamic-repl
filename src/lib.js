import { start as startRepl } from "node:repl"
import { createContext, runInContext } from 'node:vm'
import { Recoverable } from "node:repl"
import escodegen from 'escodegen'
import { parse as acornParse } from 'acorn'

/**
 * @import {Context} from 'node:vm'
 */

export const libcontext = {
    debug: false
}

export function Promise_withResolvers() {
    let resolve = (/** @type {any?} */ value) => { }
    let reject = (/** @type {any?} */ reason) => { }
    const promise = new Promise((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

/**
 * dynamic-repl
 * ```js
 * // 示例：
 * await startReplDebugServer({ }, (p)=>eval(p))
 * ```
 * @param {Record<string,object>} ctx 
 * @param {(p:string)=>any} [evaluator] (p)=>eval(p)
 */
export async function startReplDebugServer(ctx, evaluator) {
    console.info(ctx)
    let signal = Promise_withResolvers()
    let result = ctx
    /** @type{Object} */
    let context = { ...globalThis, console, process, Buffer, URLSearchParams, ...ctx }
    if (evaluator) {
        const map = new Map()
        context = new Proxy(new Object(), {
            get(_, p) {
                if (map.has(p)) {
                    return map.get(p)
                } else {
                    return evaluator(String(p))
                }
            },
            set(_, p, newValue) {
                map.set(p, newValue)
                return true
            }
        })
    }
    let contextObject = createContext(context)
    let server = startRepl({
        prompt: '\x1b[37;42mrepl >\x1b[0m ',
        async eval(cmd, context, filename, callback) {
            if (!cmd.trim()) {
                return callback(null)
            }
            try {
                result = await runInContextWithWrapper(contextObject, cmd)
                callback(null, result)
            } catch (error) {
                if (isRecoverableError(error)) {
                    return callback(new Recoverable(error))
                }
                callback(error)
            }
        },
        async completer(line, callback) {
            let cmds = Object.keys(server.commands).map(o => `.${o}`)
            if (!line) {
                cmds = ['.editor']
            }
            callback(null, [cmds.filter(o => o.startsWith(line)), line])
        }
    })
    server.defineCommand('reset', {
        help: 'Reset eval context',
        action: function () {
            contextObject = createContext(context)
            this.output.write(`Failed to load\n`)
        },
    })
    server.defineCommand('exit', {
        help: 'Exit the REPL',
        action: function () {
            server.close()
            signal.resolve(result)
        },
    })

    let ret = await signal.promise
    return ret
}

/**
 * @param {Context} context
 * @param {string} code
 */
export async function runInContextWithWrapper(context, code) {
    const wrappedCode = addReturnToLastExpression(`(async () => {\n${code}\n})();`)
    if (libcontext.debug) {
        console.info(wrappedCode)
    }
    return await runInContext(wrappedCode, context, { breakOnSigint: true })
}

/**
 * @param {Error} error
 */
function isRecoverableError(error) {
    if (error.name === 'SyntaxError') {
        return /^(Unexpected end of input|Unexpected token)/.test(error.message)
    }
    return false
}

/**
 * @param {string} code
 */
export function addReturnToLastExpression(code) {
    if (code.trim().startsWith('return ')) {
        return code
    }
    const ast = acornParse(code, {
        ranges: true,
        sourceType: 'script',
        ecmaVersion: 'latest',
    })

    /** @type{import("acorn").Statement} */
    let lastExpressionStatement = null
    let lastExpressionStatementParentNodes = []

    /**
     * @param {import("acorn").Statement|import("acorn").Program|import("acorn").Expression} node
     */
    function loop(node) {
        // console.info('loop', node.type)
        let nodes = []
        if (node.type == 'Program') nodes = node.body
        if (node.type == 'ExpressionStatement') nodes = [node.expression]
        if (node.type == 'CallExpression') nodes = [node.callee]
        if (node.type == 'ArrowFunctionExpression') nodes = [node.body]
        if (node.type == 'BlockStatement') nodes = node.body
        for (const n of nodes) {
            if (['IfStatement'].includes(n.type)) {
                lastExpressionStatement = null
                lastExpressionStatementParentNodes = null
            }
            if (['CallExpression', 'ArrowFunctionExpression', 'BlockStatement', 'IfStatement'].includes(n.type)) {
                loop(n)
                continue
            }
            if (['ExpressionStatement'].includes(n.type)) {
                lastExpressionStatement = n
                lastExpressionStatementParentNodes = nodes
                loop(n)
                continue
            }
            if (['ClassDeclaration', 'FunctionDeclaration'].includes(n.type)) {
                lastExpressionStatement = n
                lastExpressionStatementParentNodes = nodes
                continue
            }
            if (['ReturnStatement'].includes(n.type)) {
                lastExpressionStatement = null
                lastExpressionStatementParentNodes = null
                continue
            }
            if (['VariableDeclaration'].includes(n.type)) {
                lastExpressionStatement = n
                lastExpressionStatementParentNodes = nodes
                continue
            }
        }
    }
    loop(ast)
    if (lastExpressionStatement == null) { return code }
    if (lastExpressionStatement == ast.body[0]) { return code }
    if (lastExpressionStatement.type === 'ExpressionStatement') {
        let index = lastExpressionStatementParentNodes.findLastIndex(o => o === lastExpressionStatement)
        lastExpressionStatementParentNodes[index] = { type: 'ReturnStatement', argument: lastExpressionStatement.expression, range: lastExpressionStatement.range }
        return escodegen.generate(ast)
    }
    if (lastExpressionStatement.type === 'VariableDeclaration') {
        let declaration = lastExpressionStatement.declarations.at(0)
        let declarationName = null
        if (declaration.type == 'VariableDeclarator' && declaration.id.type == 'Identifier') {
            declarationName = declaration.id.name
        }
        if (declarationName) {
            lastExpressionStatementParentNodes.push({ type: 'ReturnStatement', argument: { type: 'Identifier', name: declarationName, }, })
            return escodegen.generate(ast)
        }
    }
    return code
}
