-- TV6 DEMO ONLY. Uses the synthetic identifiers from 01_tv6_demo_schema.sql.
-- The mutex serializes mutations. Locking current reads use separate mirrors,
-- because FOR UPDATE on a trigger's own table fails with MySQL error 1442.

-- Seed data is loaded before triggers on a fresh fixture; backfill mirrors once.
INSERT INTO TV6_QTV_EDGE_MIRROR (MaCapTren, MaCapDuoi)
  SELECT MaCapTren, MaCapDuoi FROM QUAN_LY_QTV;
INSERT INTO TV6_SUBJECT_ADMIN_MIRROR (MaCanBo, MaMon)
  SELECT MaCanBo, MaMon FROM QUAN_LY_MON;

DELIMITER $$

CREATE TRIGGER trg_quan_ly_qtv_no_cycle_bi
BEFORE INSERT ON QUAN_LY_QTV
FOR EACH ROW
BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  DECLARE v_done BOOLEAN DEFAULT FALSE;
  DECLARE v_cycle BOOLEAN DEFAULT FALSE;
  DECLARE v_node VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_child VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_queue JSON;
  DECLARE v_seen JSON;
  DECLARE v_i INT DEFAULT 0;
  DECLARE edge_cursor CURSOR FOR
    SELECT MaCapDuoi FROM TV6_QTV_EDGE_MIRROR WHERE MaCapTren = v_node FOR UPDATE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
  IF NEW.MaCapTren = NEW.MaCapDuoi THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Không thể tự quản lý chính mình.';
  END IF;

  SET v_queue = JSON_ARRAY(NEW.MaCapDuoi);
  SET v_seen = JSON_ARRAY(NEW.MaCapDuoi);
  WHILE v_i < JSON_LENGTH(v_queue) AND NOT v_cycle DO
    SET v_node = JSON_UNQUOTE(JSON_EXTRACT(v_queue, CONCAT('$[', v_i, ']')));
    SET v_done = FALSE;
    OPEN edge_cursor;
    FETCH edge_cursor INTO v_child;
    WHILE NOT v_done AND NOT v_cycle DO
      IF v_child = NEW.MaCapTren THEN
        SET v_cycle = TRUE;
      ELSEIF NOT JSON_CONTAINS(v_seen, JSON_QUOTE(v_child), '$') THEN
        SET v_seen = JSON_ARRAY_APPEND(v_seen, '$', v_child);
        SET v_queue = JSON_ARRAY_APPEND(v_queue, '$', v_child);
      END IF;
      FETCH edge_cursor INTO v_child;
    END WHILE;
    CLOSE edge_cursor;
    SET v_i = v_i + 1;
  END WHILE;

  IF v_cycle THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Quan hệ quản lý QTV tạo thành chu trình.';
  END IF;
END$$

CREATE TRIGGER trg_quan_ly_qtv_no_cycle_bu
BEFORE UPDATE ON QUAN_LY_QTV
FOR EACH ROW
BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  DECLARE v_done BOOLEAN DEFAULT FALSE;
  DECLARE v_cycle BOOLEAN DEFAULT FALSE;
  DECLARE v_node VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_child VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_queue JSON;
  DECLARE v_seen JSON;
  DECLARE v_i INT DEFAULT 0;
  DECLARE edge_cursor CURSOR FOR
    SELECT MaCapDuoi FROM TV6_QTV_EDGE_MIRROR
     WHERE MaCapTren = v_node
       AND NOT (MaCapTren = OLD.MaCapTren AND MaCapDuoi = OLD.MaCapDuoi)
     FOR UPDATE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
  IF NEW.MaCapTren = NEW.MaCapDuoi THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Không thể tự quản lý chính mình.';
  END IF;

  SET v_queue = JSON_ARRAY(NEW.MaCapDuoi);
  SET v_seen = JSON_ARRAY(NEW.MaCapDuoi);
  WHILE v_i < JSON_LENGTH(v_queue) AND NOT v_cycle DO
    SET v_node = JSON_UNQUOTE(JSON_EXTRACT(v_queue, CONCAT('$[', v_i, ']')));
    SET v_done = FALSE;
    OPEN edge_cursor;
    FETCH edge_cursor INTO v_child;
    WHILE NOT v_done AND NOT v_cycle DO
      IF v_child = NEW.MaCapTren THEN
        SET v_cycle = TRUE;
      ELSEIF NOT JSON_CONTAINS(v_seen, JSON_QUOTE(v_child), '$') THEN
        SET v_seen = JSON_ARRAY_APPEND(v_seen, '$', v_child);
        SET v_queue = JSON_ARRAY_APPEND(v_queue, '$', v_child);
      END IF;
      FETCH edge_cursor INTO v_child;
    END WHILE;
    CLOSE edge_cursor;
    SET v_i = v_i + 1;
  END WHILE;

  IF v_cycle THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Quan hệ quản lý QTV tạo thành chu trình.';
  END IF;
END$$

CREATE TRIGGER trg_quan_ly_mon_lock_bi BEFORE INSERT ON QUAN_LY_MON
FOR EACH ROW BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
END$$

CREATE TRIGGER trg_quan_ly_mon_last_admin_bd
BEFORE DELETE ON QUAN_LY_MON
FOR EACH ROW
BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  DECLARE v_done BOOLEAN DEFAULT FALSE;
  DECLARE v_manager VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_other_managers INT DEFAULT 0;
  DECLARE manager_cursor CURSOR FOR
    SELECT MaCanBo FROM TV6_SUBJECT_ADMIN_MIRROR
     WHERE MaMon = OLD.MaMon AND MaCanBo <> OLD.MaCanBo
     FOR UPDATE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
  OPEN manager_cursor;
  FETCH manager_cursor INTO v_manager;
  WHILE NOT v_done DO
    SET v_other_managers = v_other_managers + 1;
    FETCH manager_cursor INTO v_manager;
  END WHILE;
  CLOSE manager_cursor;

  IF v_other_managers = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Môn học phải có ít nhất một quản trị viên quản lý.';
  END IF;
END$$

CREATE TRIGGER trg_quan_ly_mon_last_admin_bu
BEFORE UPDATE ON QUAN_LY_MON
FOR EACH ROW
BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  DECLARE v_done BOOLEAN DEFAULT FALSE;
  DECLARE v_manager VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  DECLARE v_other_managers INT DEFAULT 0;
  DECLARE manager_cursor CURSOR FOR
    SELECT MaCanBo FROM TV6_SUBJECT_ADMIN_MIRROR
     WHERE MaMon = OLD.MaMon AND MaCanBo <> OLD.MaCanBo
     FOR UPDATE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;

  -- Replacing the manager identity for the same subject preserves its one link.
  -- Moving a relation away from OLD.MaMon can orphan that old subject.
  IF OLD.MaMon <> NEW.MaMon THEN
    OPEN manager_cursor;
    FETCH manager_cursor INTO v_manager;
    WHILE NOT v_done DO
      SET v_other_managers = v_other_managers + 1;
      FETCH manager_cursor INTO v_manager;
    END WHILE;
    CLOSE manager_cursor;
    IF v_other_managers = 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Môn học phải có ít nhất một quản trị viên quản lý.';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_quan_ly_qtv_mirror_ai AFTER INSERT ON QUAN_LY_QTV
FOR EACH ROW BEGIN
  INSERT INTO TV6_QTV_EDGE_MIRROR (MaCapTren, MaCapDuoi)
  VALUES (NEW.MaCapTren, NEW.MaCapDuoi);
END$$

CREATE TRIGGER trg_quan_ly_qtv_mirror_au AFTER UPDATE ON QUAN_LY_QTV
FOR EACH ROW BEGIN
  DELETE FROM TV6_QTV_EDGE_MIRROR
   WHERE MaCapTren = OLD.MaCapTren AND MaCapDuoi = OLD.MaCapDuoi;
  INSERT INTO TV6_QTV_EDGE_MIRROR (MaCapTren, MaCapDuoi)
  VALUES (NEW.MaCapTren, NEW.MaCapDuoi);
END$$

CREATE TRIGGER trg_quan_ly_qtv_mirror_ad AFTER DELETE ON QUAN_LY_QTV
FOR EACH ROW BEGIN
  DELETE FROM TV6_QTV_EDGE_MIRROR
   WHERE MaCapTren = OLD.MaCapTren AND MaCapDuoi = OLD.MaCapDuoi;
END$$

CREATE TRIGGER trg_quan_ly_qtv_lock_bd BEFORE DELETE ON QUAN_LY_QTV
FOR EACH ROW BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
END$$

CREATE TRIGGER trg_quan_ly_mon_mirror_ai AFTER INSERT ON QUAN_LY_MON
FOR EACH ROW BEGIN
  INSERT INTO TV6_SUBJECT_ADMIN_MIRROR (MaCanBo, MaMon)
  VALUES (NEW.MaCanBo, NEW.MaMon);
END$$

CREATE TRIGGER trg_quan_ly_mon_mirror_au AFTER UPDATE ON QUAN_LY_MON
FOR EACH ROW BEGIN
  DELETE FROM TV6_SUBJECT_ADMIN_MIRROR
   WHERE MaCanBo = OLD.MaCanBo AND MaMon = OLD.MaMon;
  INSERT INTO TV6_SUBJECT_ADMIN_MIRROR (MaCanBo, MaMon)
  VALUES (NEW.MaCanBo, NEW.MaMon);
END$$

CREATE TRIGGER trg_quan_ly_mon_mirror_ad AFTER DELETE ON QUAN_LY_MON
FOR EACH ROW BEGIN
  DELETE FROM TV6_SUBJECT_ADMIN_MIRROR
   WHERE MaCanBo = OLD.MaCanBo AND MaMon = OLD.MaMon;
END$$

-- FK cascades skip QUAN_LY_MON triggers, so remove mirror rows at parent delete.
CREATE TRIGGER trg_mon_hoc_mirror_bd BEFORE DELETE ON MON_HOC
FOR EACH ROW BEGIN
  DECLARE v_lock TINYINT UNSIGNED;
  SELECT Id INTO v_lock FROM TV6_TEST_MUTEX WHERE Id = 1 FOR UPDATE;
  DELETE FROM TV6_SUBJECT_ADMIN_MIRROR WHERE MaMon = OLD.MaMon;
END$$

DELIMITER ;
