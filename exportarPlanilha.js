const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { google } = require('googleapis');

dotenv.config();

const SPREADSHEET_ID = '1B9YwKa7k7p59_FHz6RgiI72gndEite8WHvKm1AhaMxg';
const RANGE = 'CONTROLE DE PRODUÇÃO!A:Q';
const CUTOFF_DATE_PLANILHA_MS = new Date(2026, 5, 12, 23, 59, 59).getTime();

function parseNumber(value) {
    if (!value && value !== 0) return 0;
    let cleanValue = value.toString().replace('R$', '').trim();
    if (cleanValue === '') return 0;
    cleanValue = cleanValue.replace(/\./g, '').replace(',', '.');
    const num = parseFloat(cleanValue);
    return isNaN(num) ? 0 : Math.round(num);
}

async function exportar() {
    let auth;
    if (process.env.GOOGLE_CREDENTIALS) {
        let rawCreds = process.env.GOOGLE_CREDENTIALS.trim();
        if ((rawCreds.startsWith('"') && rawCreds.endsWith('"')) || (rawCreds.startsWith("'") && rawCreds.endsWith("'"))) {
            rawCreds = rawCreds.slice(1, -1);
        }
        const credsObj = JSON.parse(rawCreds);
        let privateKey = credsObj.private_key;
        if (privateKey && privateKey.includes('\\n')) {
            privateKey = privateKey.replace(/\\n/g, '\n');
        }
        auth = new google.auth.GoogleAuth({
            credentials: {
                client_email: credsObj.client_email,
                private_key: privateKey,
                project_id: credsObj.project_id
            },
            scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
        });
    } else {
        auth = new google.auth.GoogleAuth({
            keyFile: 'credentials.json',
            scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
        });
    }

    const sheets = google.sheets({ version: 'v4', auth });
    console.log('Buscando dados da planilha no Google Sheets...');

    const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: RANGE
    });

    const rows = response.data.values || [];
    const processedData = [];

    rows.slice(1).forEach(row => {
        const dateStr = row[1];
        if (dateStr && dateStr !== '') {
            const p = dateStr.split('/');
            if (p.length === 3) {
                const rowTime = new Date(p[2], p[1] - 1, p[0]).getTime();
                if (rowTime <= CUTOFF_DATE_PLANILHA_MS) {
                    processedData.push({
                        data: dateStr,
                        oficina: row[2],
                        item: row[3],
                        internos: parseNumber(row[8]),
                        producao: parseNumber(row[11]),
                        saida: parseNumber(row[12]),
                        producaoDia: parseNumber(row[13]),
                        estoqueDia: parseNumber(row[14]),
                        estoqueGeral: parseNumber(row[15]),
                        observacoes: row[16] || '',
                        origem: 'PLANILHA',
                        destino: '',
                        justificativa: '',
                        horarios: '',
                        subgrupos_producao: {},
                        subgrupos_saida: {}
                    });
                }
            }
        }
    });

    const dirPath = path.join(__dirname, 'data');
    fs.mkdirSync(dirPath, { recursive: true });

    const filePath = path.join(dirPath, 'planilha_historica.json');
    fs.writeFileSync(filePath, JSON.stringify(processedData, null, 2), 'utf8');

    console.log(`Concluído! ${processedData.length} registros salvos em: ${filePath}`);
}

exportar().catch(err => {
    console.error('Erro ao exportar planilha:', err.message);
    process.exit(1);
});