-- Run only against the marked synthetic lms_tv6_demo fixture.
-- Valid 1:N hierarchy change, mirror update, then rollback of both tables.
START TRANSACTION;
UPDATE QUAN_TRI_VIEN SET MaCapTren = '00001' WHERE MaCanBo = '00002';
UPDATE QUAN_TRI_VIEN SET MaCapTren = '00002' WHERE MaCanBo = '00003';
SELECT MaCanBo, MaCapTren FROM TV6_QTV_HIERARCHY_MIRROR ORDER BY MaCanBo;
ROLLBACK;
SELECT COUNT(*) AS remaining_demo_edges FROM QUAN_TRI_VIEN WHERE MaCapTren IS NOT NULL;
SELECT COUNT(*) AS remaining_mirror_edges FROM TV6_QTV_HIERARCHY_MIRROR WHERE MaCapTren IS NOT NULL;
