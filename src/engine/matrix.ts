/** Dense LU factorisation with partial pivoting, factored once and solved many times. */
export class LU {
  private a: Float64Array
  private perm: Int32Array
  private n: number

  constructor(matrix: Float64Array, n: number) {
    this.n = n
    const a = (this.a = matrix.slice())
    const perm = (this.perm = new Int32Array(n))
    for (let i = 0; i < n; i++) perm[i] = i
    for (let col = 0; col < n; col++) {
      let pivot = col
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(a[r * n + col]) > Math.abs(a[pivot * n + col])) pivot = r
      }
      if (pivot !== col) {
        for (let k = 0; k < n; k++) {
          const t = a[col * n + k]
          a[col * n + k] = a[pivot * n + k]
          a[pivot * n + k] = t
        }
        const t = perm[col]
        perm[col] = perm[pivot]
        perm[pivot] = t
      }
      const d = a[col * n + col]
      if (d === 0) continue
      for (let r = col + 1; r < n; r++) {
        const f = a[r * n + col] / d
        if (f === 0) continue
        a[r * n + col] = f
        for (let k = col + 1; k < n; k++) a[r * n + k] -= f * a[col * n + k]
      }
    }
  }

  solve(b: Float64Array, x: Float64Array): void {
    const { a, n, perm } = this
    for (let i = 0; i < n; i++) {
      let s = b[perm[i]]
      for (let k = 0; k < i; k++) s -= a[i * n + k] * x[k]
      x[i] = s
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = x[i]
      for (let k = i + 1; k < n; k++) s -= a[i * n + k] * x[k]
      const d = a[i * n + i]
      x[i] = d === 0 ? 0 : s / d
    }
  }
}
