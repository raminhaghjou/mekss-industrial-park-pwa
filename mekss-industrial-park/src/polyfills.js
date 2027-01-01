/** Small gaps in older phone browsers (before Chrome 97 / Safari 15.4) that would stop the app at start. */
if (!Object.hasOwn) {
  Object.defineProperty(Object, 'hasOwn', { configurable: true, writable: true, value: (object, key) => Object.prototype.hasOwnProperty.call(object, key) });
}
for (const [name, value] of Object.entries({
  at(index) {
    const position = Math.trunc(index) || 0;
    return this[position < 0 ? this.length + position : position];
  },
  findLast(predicate, thisArg) {
    for (let index = this.length - 1; index >= 0; index -= 1) {
      if (predicate.call(thisArg, this[index], index, this)) return this[index];
    }
    return undefined;
  },
})) {
  if (!Array.prototype[name]) Object.defineProperty(Array.prototype, name, { configurable: true, writable: true, value });
}
