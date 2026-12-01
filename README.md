# Camila Lash — Agendamento online

Site onde as clientes escolhem serviço, dia e horário e agendam sozinhas.
Tudo fica salvo numa **planilha do Google**, que é também onde o salão gerencia a agenda.

```
Site (index.html)  ⇄  Google Apps Script (API)  ⇄  Planilha Google
```

## Arquivos

| Arquivo | Para quê |
|---|---|
| `public/index.html`, `public/styles.css`, `public/app.js` | O app de agendamento (em etapas) |
| `public/config.js` | Onde vai a URL da API (Apps Script) |
| `.github/workflows/pages.yml` | Publica o site no GitHub Pages a cada push |
| `apps-script/Code.gs` | Código que roda dentro da planilha |
| `apps-script/appsscript.json` | Manifesto do Apps Script (fuso horário de São Paulo) |

Sem a URL configurada, o site roda em **modo demonstração** (dados de exemplo, nada é salvo).

---

## 1. Criar a planilha e a API (10 min)

1. Acesse [sheets.new](https://sheets.new) e dê o nome **Camila Lash — Agenda**.
2. Menu **Extensões → Apps Script**.
3. Apague o conteúdo de `Código.gs` e cole todo o conteúdo de [`apps-script/Code.gs`](apps-script/Code.gs). Salve (Ctrl+S).
4. (Recomendado) Em **Configurações do projeto** (engrenagem), marque *Mostrar arquivo de manifesto "appsscript.json"* e cole o conteúdo de [`apps-script/appsscript.json`](apps-script/appsscript.json).
5. No topo, escolha a função **`setup`** e clique em **Executar**. Autorize o acesso com sua conta Google
   (em "O Google não verificou este app", clique em *Avançado → Acessar*). As abas serão criadas.
6. Clique em **Implantar → Nova implantação**:
   - Tipo: **App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
7. Copie a **URL do app da Web** (termina em `/exec`).

## 2. Ligar o site à planilha

Abra `public/config.js` e cole a URL:

```js
window.CAMILA_CONFIG = {
  SCRIPT_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
};
```

## 3. Publicar (GitHub Pages)

O site está em **https://otremba.github.io/camilalash/** e é republicado automaticamente
a cada `git push` na branch `main` (veja a aba *Actions* do repositório).

Depois, coloque o link na bio do Instagram e no WhatsApp Business. 💕

---

## Como o salão usa a planilha

| Aba | O que fazer |
|---|---|
| **Agendamentos** | Onde chegam os agendamentos. Para **cancelar**, mude a coluna *Status* para `Cancelado` — o horário volta a ficar livre. Para remarcar, altere *Data*/*Hora*. |
| **Serviços** | Nome, duração (min), descrição e foto (URL opcional — sem foto, o site usa uma imagem ilustrativa). Coluna *Ativo* = `Não` esconde o serviço do site. |
| **Horários** | Dias e horários de funcionamento, com pausa de almoço opcional. Use o formato `09:00`. |
| **Bloqueios** | Folgas, feriados, compromissos. Informe a data (`2026-12-25` ou `25/12/2026`); deixe *Início* vazio para bloquear o dia inteiro, ou informe `14:00`–`16:00` para só um período. |
| **Configuração** | WhatsApp, Instagram, endereço, intervalo entre horários, antecedência mínima, até quantos dias à frente, e-mail de aviso de novos agendamentos. |

As mudanças na planilha aparecem no site na hora — não precisa reimplantar.

### Alterei o `Code.gs`. E agora?

**Implantar → Gerenciar implantações → ✏️ Editar → Versão: Nova versão → Implantar.**
Assim a URL continua a mesma e o site não precisa ser alterado.

## Proteções incluídas

- Dois clientes não conseguem pegar o mesmo horário (trava + nova checagem no momento da gravação).
- Respeita duração do serviço, pausa, bloqueios e antecedência mínima.
- Campo invisível anti-robô.
- Os dados das clientes ficam só na planilha; o site nunca expõe a lista de agendamentos — apenas os horários livres.

## Testar localmente

```powershell
npx serve public
```
