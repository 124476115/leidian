// StateMachine — 通用状态机（§6.1 GameState / §6.2 BossState）
// 规格：状态转换必须幂等 —— 同一触发条件连续成立时不得重复执行
// 一次性副作用（§6.1 注释）。transitionTo() 对“已在目标状态”或
// “不允许的转换”返回 false，调用方据此跳过一次性副作用。

export class StateMachine {
  /**
   * @param {string} initialState 初始状态
   * @param {Record<string,string[]>} transitions 允许转换表: from -> [to,...]
   */
  constructor(initialState, transitions = {}) {
    this.current = initialState;
    this.transitions = transitions;
    this._handlers = { onEnter: [], onExit: [] };
  }

  canTransition(next) {
    return (this.transitions[this.current] || []).includes(next);
  }

  /**
   * 尝试切换到 next。
   * @returns {boolean} true=成功切换；false=已在目标状态或转换不被允许
   */
  transitionTo(next) {
    if (next === this.current) return false; // 幂等
    if (!this.canTransition(next)) return false;
    const prev = this.current;
    this._emit('onExit', prev, next);
    this.current = next;
    this._emit('onEnter', next, prev);
    return true;
  }

  is(state) {
    return this.current === state;
  }

  in(...states) {
    return states.includes(this.current);
  }

  onEnter(handler) {
    this._handlers.onEnter.push(handler);
  }

  onExit(handler) {
    this._handlers.onExit.push(handler);
  }

  _emit(event, a, b) {
    for (const h of this._handlers[event]) h(a, b);
  }
}
