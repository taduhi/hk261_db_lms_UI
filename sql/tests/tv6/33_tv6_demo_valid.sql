-- Run only against the marked synthetic lms_tv6_demo fixture.
-- Valid graph change, mirror update, then rollback of both tables.
START TRANSACTION;
INSERT INTO QUAN_LY_QTV (MaCapTren, MaCapDuoi) VALUES ('00001', '00002');
INSERT INTO QUAN_LY_QTV (MaCapTren, MaCapDuoi) VALUES ('00002', '00003');
SELECT MaCapTren, MaCapDuoi FROM TV6_QTV_EDGE_MIRROR ORDER BY MaCapTren;
ROLLBACK;
SELECT COUNT(*) AS remaining_demo_edges FROM QUAN_LY_QTV;
SELECT COUNT(*) AS remaining_mirror_edges FROM TV6_QTV_EDGE_MIRROR;
