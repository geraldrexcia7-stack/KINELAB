ALTER USER 'kinelab_app'@'localhost' IDENTIFIED BY 'admindb123';
USE kinelab_app;
SHOW Tables;
ALTER USER 'kinelab_app'@'localhost'
  IDENTIFIED BY 'admindb123';
  ALTER USER 'kinelab_app'@'localhost' IDENTIFIED BY 'admindb123';
  GRANT SELECT, INSERT, UPDATE, DELETE
ON `kinelab_app`.*
TO 'kinelab_app'@'localhost';
USE kinelab_app;
SHOW TABLES;
