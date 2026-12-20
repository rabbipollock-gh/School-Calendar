import test from 'node:test'
import assert from 'node:assert/strict'
import { compareCalendars, planSync } from '../src/utils/syncCompare.js'
import { classifySchoolDay, countSchoolDays } from '../src/utils/schoolDays.js'
import { buildNextYearState, nextAcademicYear, nextYearId } from '../src/utils/nextYearState.js'
import { getAcademicYearOptions } from '../src/utils/academicMonths.js'

const cal = (events = {}, settings = {}) => ({ events, settings, categories: [], schoolInfo: { name: 'X', logo: 'abc' } })

test('same content is the same, whatever the key order or save time', () => {
  const a = { ...cal({ '2026-09-01': [{ id: '1', label: 'A' }] }), _savedAt: 'x' }
  const b = { schoolInfo: { logo: 'abc', name: 'X' }, categories: [], settings: {}, events: { '2026-09-01': [{ label: 'A', id: '1' }], '2026-09-02': [] } }
  assert.equal(compareCalendars(a, b).same, true)
})

test('differences are found', () => {
  const a = cal({ '2026-09-01': [{ id: '1', label: 'A' }] })
  assert.deepEqual(compareCalendars(a, cal({ '2026-09-01': [{ id: '1', label: 'B' }] })), { same: false, dates: ['2026-09-01'], other: false })
  assert.equal(compareCalendars(a, { ...a, schoolInfo: { name: 'X', logo: null } }).other, true)
})

test('student days leave out no-school and staff-only days', () => {
  const events = {
    '2026-09-07': [{ category: 'no-school' }],
    '2026-09-08': [{ category: 'staff' }],
    '2026-09-09': [{ category: 'staff' }, { category: 'early-dismissal' }],
  }
  const r = countSchoolDays('2026-09-07', '2026-09-13', events)
  assert.deepEqual([r.weekdays, r.off, r.staff, r.student], [5, 1, 1, 3])
  assert.equal(r.numbers['2026-09-09'], 1)
  assert.equal(countSchoolDays('', '2026-09-13', events), null)
  assert.equal(classifySchoolDay([]), 'student')
})

test('next year is a separate, undated copy and leaves this year alone', () => {
  const state = cal({ '2026-09-07': [{ id: '1' }] }, { academicYear: '2026-2027', theme: 'custom', firstDayOfSchool: '2026-08-19', locked: true })
  const before = structuredClone(state)
  const next = buildNextYearState(state, nextAcademicYear('2026-2027'), '5788')
  assert.deepEqual(state, before)
  assert.deepEqual(next.events, {})
  assert.equal(next.schoolInfo.logo, 'abc')
  assert.deepEqual([next.settings.academicYear, next.settings.hebrewYear, next.settings.theme, next.settings.firstDayOfSchool, next.settings.locked], ['2027-2028', '5788', 'custom', '', false])
  assert.equal(nextYearId('yayoe', '2027-2028'), 'yayoe-2027-28')
  assert.equal(nextYearId('yayoe-2027-28', '2028-2029'), 'yayoe-2028-29')
})

test('year menu always includes the calendar\'s own year', () => {
  const o = getAcademicYearOptions('2019-2020', new Date(2026, 11, 20))
  assert.ok(o.includes('2019-2020') && o.includes('2027-2028') && o.includes('2026-2027'))
})

test('sync: never silently replaces a calendar that came from somewhere else', () => {
  const cloudUpdatedAt = '2026-12-20T13:00:00+00:00'
  assert.equal(planSync({ same: true, cloudUpdatedAt }), 'none')
  assert.equal(planSync({ same: false, localCloudVersion: '2026-12-20T13:00:00.000Z', cloudUpdatedAt }), 'upload')
  assert.equal(planSync({ same: false, localCloudVersion: '2026-12-19T13:00:00.000Z', cloudUpdatedAt }), 'ask')
  assert.equal(planSync({ same: false, localCloudVersion: undefined, cloudUpdatedAt }), 'ask')
})
