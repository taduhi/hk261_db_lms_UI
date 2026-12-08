'use strict';

// This mapping targets only the clearly labeled TV6 test fixture. It is not the
// missing CO2014 production/course schema and must not be used against it.
const TABLES = Object.freeze({ users: 'NGUOI_DUNG', admins: 'QUAN_TRI_VIEN', lecturers: 'GIANG_VIEN', students: 'SINH_VIEN', phones: 'SO_DIEN_THOAI', departments: 'KHOA', subjects: 'MON_HOC', subjectAdmins: 'QUAN_LY_MON', adminManagers: 'QUAN_LY_QTV', lecturerManagers: 'QUAN_LY_GV', studentManagers: 'QUAN_LY_SV', classes: 'LOP_HOC', enrollments: 'THAM_GIA' });
// Updatable compatibility views preserve the official 01_schema.sql column names.
// No view shadows or renames an original CO2014 table.
const CO2014_TABLES = Object.freeze({ users: 'NGUOI_DUNG', admins: 'TV6_CO2014_ADMINS', lecturers: 'TV6_CO2014_LECTURERS', students: 'TV6_CO2014_STUDENTS', phones: 'TV6_CO2014_PHONES', departments: null, subjects: 'MON_HOC', subjectAdmins: 'TV6_CO2014_SUBJECT_ADMINS', adminManagers: 'TV6_CO2014_ADMIN_EDGES', lecturerManagers: 'TV6_CO2014_LECTURER_ADMINS', studentManagers: 'TV6_CO2014_STUDENT_ADMINS', classes: 'TV6_CO2014_CLASSES', enrollments: 'TV6_CO2014_ENROLLMENTS' });
const ROLES = Object.freeze({ admin: { label: 'Quản trị viên', table: TABLES.admins, code: 'MaCanBo' }, lecturer: { label: 'Giảng viên', table: TABLES.lecturers, code: 'MaGiangVien' }, student: { label: 'Sinh viên', table: TABLES.students, code: 'MSSV' } });
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
for (const table of [...Object.values(TABLES), ...Object.values(CO2014_TABLES)].filter(Boolean)) if (!IDENTIFIER.test(table)) throw new Error('Unsafe demo schema identifier.');
module.exports = { TABLES, CO2014_TABLES, ROLES, DEMO_SCHEMA_NAME: 'lms_tv6_demo' };
