const http = require('http');
const sqlite3 = require('sqlite3').verbose();
const url = require('url');

// Crear base de datos
const db = new sqlite3.Database('./saldos.db');

// Crear tabla y datos de ejemplo ANTES de iniciar el servidor
db.serialize(() => {
    // Crear tabla si no existe
    db.run(`
        CREATE TABLE IF NOT EXISTS saldos (
            usuario TEXT PRIMARY KEY,
            saldo REAL DEFAULT 0,
            tipo TEXT DEFAULT 'chofer',
            qr TEXT
        )
    `);

    // Insertar datos de ejemplo (si no existen)
    db.run("INSERT OR IGNORE INTO saldos (usuario, saldo, tipo, qr) VALUES ('admin', 10000, 'master', 'qr_admin_001')");
    db.run("INSERT OR IGNORE INTO saldos (usuario, saldo, tipo, qr) VALUES ('pedro', 2000, 'chofer', 'qr_pedro_001')");
    db.run("INSERT OR IGNORE INTO saldos (usuario, saldo, tipo, qr) VALUES ('juan', 5000, 'chofer', 'qr_juan_001')");
    db.run("INSERT OR IGNORE INTO saldos (usuario, saldo, tipo, qr) VALUES ('mario', 1000, 'chofer', 'qr_mario_001')");
    db.run("INSERT OR IGNORE INTO saldos (usuario, saldo, tipo, qr) VALUES ('daniel', 2000, 'chofer', 'qr_daniel_001')");

    console.log('✅ Base de datos lista');
});

// Crear servidor
const server = http.createServer((req, res) => {
    // Endpoint para recibir webhook de pago
    if (req.method === 'POST' && req.url === '/webhook') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                console.log('🔔 Pago recibido:', data);

                const usuario = data.usuario;
                const monto = data.monto || 0;

                db.run(
                    'UPDATE saldos SET saldo = saldo - ? WHERE usuario = ?',
                    [monto, usuario],
                    function(err) {
                        if (err) {
                            console.error('Error al actualizar saldo:', err);
                            res.writeHead(500);
                            res.end(JSON.stringify({ error: 'Error interno' }));
                            return;
                        }

                        if (this.changes === 0) {
                            res.writeHead(404);
                            res.end(JSON.stringify({ error: 'Usuario no encontrado' }));
                            return;
                        }

                        console.log(`✅ Saldo actualizado para ${usuario}. Descuento: $${monto}`);
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({
                            status: 'ok',
                            mensaje: `Saldo actualizado para ${usuario}`
                        }));
                    }
                );
            } catch (e) {
                console.error('Error al procesar webhook:', e);
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Datos inválidos' }));
            }
        });
    }

    // Endpoint para consultar saldo por QR
    else if (req.method === 'GET' && req.url.startsWith('/saldo')) {
        const query = url.parse(req.url, true).query;
        const qr = query.qr;

        if (!qr) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Se requiere parámetro qr' }));
            return;
        }

        db.get('SELECT usuario, saldo, tipo FROM saldos WHERE qr = ?', [qr], (err, row) => {
            if (err || !row) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'QR no encontrado' }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ usuario: row.usuario, saldo: row.saldo, tipo: row.tipo }));
        });
    } else {
        res.writeHead(404);
        res.end('Ruta no encontrada');
    }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`✅ Servidor corriendo en puerto ${PORT}`);
    console.log('📡 Endpoint webhook: /webhook');
    console.log('📊 Consultar saldo: /saldo?qr=qr_pedro_001');
});
