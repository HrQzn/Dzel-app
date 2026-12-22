# Bibliotecas do site

Tudo que o site usa de terceiros fica aqui, em versão fixa. Antes vinha de quatro
endereços de fora, e parte deles entregava sempre "a mais nova", sem aviso.

| Pasta | Para que serve | Origem | Licença |
|---|---|---|---|
| `supabase-js-2.120.1` | Conversa com o banco | npm `@supabase/supabase-js`, `dist/umd/supabase.js` | MIT, Supabase |
| `chart.js-4.6.3` | Gráficos do Painel | npm `chart.js`, `dist/chart.umd.min.js` | MIT, Chart.js Contributors |
| `chartjs-plugin-datalabels-2.0.0` | Números nos gráficos | npm `chartjs-plugin-datalabels` | MIT, chartjs-plugin-datalabels contributors |
| `sheetjs-0.20.3` | Importar e exportar planilhas | `cdn.sheetjs.com`, pacote oficial `xlsx-0.20.3`, `dist/xlsx.full.min.js` | Apache 2.0, SheetJS LLC |
| `jspdf-4.2.1` | Arquivos PDF | npm `jspdf`, `dist/jspdf.umd.min.js` | MIT, James Hall e yWorks GmbH |
| `fontawesome-6.0.0` | Ícones | npm `@fortawesome/fontawesome-free` | CC BY 4.0, SIL OFL 1.1 e MIT, Fonticons |
| `fontes-2026-12` | Letras Plus Jakarta Sans e JetBrains Mono | Google Fonts, só `latin` e `latin-ext` | SIL OFL 1.1 |

Os arquivos são os originais, sem alteração. Os do npm foram conferidos com o código de
verificação (sha512) publicado por ele. A biblioteca de planilhas não é atualizada no npm:
a origem oficial é o site dela.

## Para atualizar uma biblioteca

1. Baixe o pacote oficial na versão desejada.
2. Crie uma pasta nova com o número da versão no nome. O navegador guarda estes arquivos
   por um ano: com o mesmo nome, a pessoa continuaria com o antigo.
3. Troque o caminho em `index.html` (ou em `assets/js/01-core.js`, no caso de PDF e planilhas).
4. Teste as telas que usam a biblioteca e só então apague a pasta antiga.

Um endereço de fora precisa entrar na linha `Content-Security-Policy` do `index.html`.
Sem isso, o navegador bloqueia.
