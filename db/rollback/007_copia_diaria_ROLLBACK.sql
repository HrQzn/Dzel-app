-- Desfaz a 007: para a rotina e APAGA todas as cópias guardadas.
select cron.unschedule('copia-diaria');
drop function if exists copias.copiar_registros();
drop table if exists copias.diarias;
drop schema if exists copias;
