'use strict';

const { TABLES, CO2014_TABLES, DEMO_SCHEMA_NAME } = require('../schema-contract');
const { schemaNotConfigured } = require('../errors');

function createClassDAL(pool, config = {}) {
  const tables = config.kind === 'co2014' ? CO2014_TABLES : TABLES;
  const assertDemo = () => {
    const isolatedDemo = config.kind !== 'co2014' && config.database === DEMO_SCHEMA_NAME;
    const copiedCo2014 = config.kind === 'co2014' && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
    if ((!isolatedDemo && !copiedCo2014) || config.demoAck !== 'I_UNDERSTAND') throw schemaNotConfigured();
  };
  async function listForUser(user) {
    assertDemo();
    if (user.roleKey === 'admin') return [];
    let sql;
    let params;
    if (user.roleKey === 'lecturer') {
      sql = `SELECT c.MaMon subject,c.HocKy term,c.TenLop name,c.TrangThai status,c.SiSo classCount,m.TenMon subjectName
        FROM ${tables.classes} c JOIN ${tables.subjects} m ON m.MaMon=c.MaMon
        WHERE c.MaGiangVien=? ORDER BY c.HocKy DESC,c.MaMon,c.TenLop`;
      params = [user.code];
    } else if (user.roleKey === 'student') {
      sql = `SELECT c.MaMon subject,c.HocKy term,c.TenLop name,c.TrangThai status,c.SiSo classCount,
          m.TenMon subjectName,t.DiemTrungBinh average
        FROM ${tables.enrollments} t
        JOIN ${tables.classes} c USING (MaMon,HocKy,TenLop)
        JOIN ${tables.subjects} m ON m.MaMon=c.MaMon
        WHERE t.MSSV=? ORDER BY c.HocKy DESC,c.MaMon,c.TenLop`;
      params = [user.code];
    } else return [];
    const [rows] = await pool.execute(sql, params);
    return rows;
  }
  return { listForUser };
}

module.exports = { createClassDAL };
