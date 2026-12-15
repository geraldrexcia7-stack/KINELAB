SELECT user, host FROM mysql.user WHERE user = 'kinelab_app';
ALTER USER 'kinelab_app'@'localhost' IDENTIFIED BY 'Gerald120307';
GRANT SELECT, INSERT, UPDATE, DELETE
  ON kinelab.* TO 'kinelab_app'@'localhost';