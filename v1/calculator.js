/* On-screen scientific calculator. evaluate() is a small parser, so typed text is never run as code. */
const Calculator = (() => {
  let degrees = false;

  function evaluate(text) {
    const tokens = text.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[π√]|[-+*/^()!]/g) || [];
    if (tokens.join("") !== text.replace(/\s/g, "")) throw new Error("Bad input");
    let pos = 0;
    const peek = () => tokens[pos];
    const angle = x => degrees ? x * Math.PI / 180 : x;
    const functions = {
      sin: x => Math.sin(angle(x)), cos: x => Math.cos(angle(x)), tan: x => Math.tan(angle(x)),
      ln: Math.log, log: Math.log10, exp: Math.exp, "√": Math.sqrt
    };
    function sum() {
      let v = product();
      while (peek() === "+" || peek() === "-") v = tokens[pos++] === "+" ? v + product() : v - product();
      return v;
    }
    function product() {
      let v = unary();
      while (peek() === "*" || peek() === "/") v = tokens[pos++] === "*" ? v * unary() : v / unary();
      return v;
    }
    function unary() {
      if (peek() === "-") { pos++; return -unary(); }
      if (peek() === "+") { pos++; return unary(); }
      const base = postfix();
      if (peek() === "^") { pos++; return Math.pow(base, unary()); }
      return base;
    }
    function postfix() {
      let v = atom();
      while (peek() === "!") {
        pos++;
        if (v < 0 || v > 170 || !Number.isInteger(v)) throw new Error("Bad factorial");
        let f = 1;
        for (let i = 2; i <= v; i++) f *= i;
        v = f;
      }
      return v;
    }
    function atom() {
      const t = tokens[pos++];
      if (t === undefined) throw new Error("Incomplete");
      if (t === "(") {
        const v = sum();
        if (tokens[pos++] !== ")") throw new Error("Missing )");
        return v;
      }
      if (t === "π") return Math.PI;
      if (t === "e") return Math.E;
      if (Object.hasOwn(functions, t)) return functions[t](atom());
      if (/^[\d.]/.test(t)) return Number(t);
      throw new Error("Bad input");
    }
    const value = sum();
    if (pos !== tokens.length || !Number.isFinite(value)) throw new Error("Error");
    return Number(value.toPrecision(12));
  }

  const KEYS = [
    ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["(", "("], [")", ")"],
    ["ln", "ln("], ["log", "log("], ["exp", "exp("], ["√", "√("], ["xʸ", "^"],
    ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "/"], ["C", "clear"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["×", "*"], ["⌫", "back"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["−", "-"], ["n!", "!"],
    ["0", "0"], [".", "."], ["π", "π"], ["+", "+"], ["=", "equals"]
  ];

  function toggle() {
    const open = document.getElementById("calc");
    if (open) { open.remove(); return; }
    const box = document.createElement("div");
    box.id = "calc";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Calculator");
    box.innerHTML = `<div class="calc-head"><b>Scientific Calculator</b><button data-c="mode"></button><button data-c="close" aria-label="Close calculator">✕</button></div>
      <input aria-label="Calculation" autocomplete="off"><div class="calc-keys">${KEYS.map(([label, c]) => `<button data-c="${c}">${label}</button>`).join("")}</div>`;
    const input = box.querySelector("input");
    const mode = box.querySelector("[data-c=mode]");
    const showMode = () => { mode.textContent = degrees ? "Degrees" : "Radians"; };
    const equals = () => { try { input.value = evaluate(input.value.toLowerCase()); } catch { input.value = "Error"; } };
    showMode();
    box.addEventListener("click", e => {
      const c = e.target.dataset.c;
      if (!c) return;
      if (c === "close") return box.remove();
      if (c === "mode") { degrees = !degrees; return showMode(); }
      if (c === "equals") return equals();
      if (input.value === "Error") input.value = "";
      if (c === "clear") input.value = "";
      else if (c === "back") input.value = input.value.slice(0, -1);
      else input.value += c;
    });
    input.addEventListener("keydown", e => { if (e.key === "Enter") equals(); });
    document.body.append(box);
    input.focus();
  }
  return { toggle, evaluate, close: () => document.getElementById("calc")?.remove() };
})();
