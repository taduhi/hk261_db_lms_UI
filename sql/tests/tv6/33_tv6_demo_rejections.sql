-- Run these statements individually against the marked synthetic fixture.
-- Each must fail with errno 1644 / SQLSTATE 45000 and the stated rule.

-- Self-management is forbidden.
UPDATE QUAN_TRI_VIEN SET MaCapTren = '00001' WHERE MaCanBo = '00001';

-- TV6-SUBJ-2 has only admin 00003 in the seed; its last link cannot be removed.
DELETE FROM QUAN_LY_MON WHERE MaCanBo='00003' AND MaMon='TV6-SUBJ-2';
