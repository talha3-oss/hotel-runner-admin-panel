/** A long number to be kept digit for digit. Excel rounds anything over 15
 *  digits, and a bank transaction id has 22. */
export const exactly = (digits: string) => ({ digits })

type Cell = string | number | null | undefined | ReturnType<typeof exactly>

const quoted = (text: string) => `"${text.replace(/"/g, '""')}"`

function cell(value: Cell): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return String(value)
  if (typeof value === 'object') return /^\d+$/.test(value.digits) ? quoted(`="${value.digits}"`) : cell(value.digits)
  // A guest types their own name. Without this, one that starts like a formula
  // would run as one when the file is opened.
  return quoted(/^\s*[=+\-@]/.test(value) ? `'${value}` : value)
}

export const toCsv = (rows: Cell[][]) => rows.map(row => row.map(cell).join(',')).join('\r\n')

/** Save rows as a file. The mark at the front is what makes Excel read Arabic names. */
export function downloadCsv(name: string, rows: Cell[][]) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
