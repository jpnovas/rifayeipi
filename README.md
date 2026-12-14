# RifaBlindada Club

Sistema de gestión integral de rifas para clubes y entidades, con **motor paramétrico de cobertura para Quiniela Oficial**. Calcula automáticamente cuánto y qué números jugar el día del sorteo para cubrir todos los premios, administra el ciclo de vida de las boletas y resuelve el Bono Contado en dos etapas (Vespertina → Nocturna).

> Estado: aplicación completa lista para usar con datos demo. Persistencia Firestore con caché offline y fallback local automático.

---

## ✨ Funcionalidades

### Panel ejecutivo
- Recaudación total, boletas pagas, en cuotas, disponibles, devueltas y caídas.
- **Semáforo financiero**: caja disponible vs. costo de cobertura, margen neto blindado.
- Ingresos extraordinarios por mora y por devoluciones.
- Alertas operativas: cuotas vencidas, pagos contado sin números, números que superan el tope de banca.
- Tabla de premios con apuesta por número calculada en vivo.
- Rendición resumida por vendedor y avance de campaña.

### Boletas y cobranza
- Buscador instantáneo por número de boleta, número de 4 cifras, comprador, teléfono o vendedor.
- Filtros por estado, vendedor y plan de pago.
- Código de colores por estado (paga, en cuotas, disponible, reservada, caída, devuelta).
- Venta contado o en cuotas, cobro de cuotas, cobro de saldo con Bono Contado.
- Devolución, marca de caída y liberación de números para reventa.
- **Corte por mora masivo** y liberación masiva de caídas.
- Asignación y reclamo de talonarios por vendedor.
- Historial de auditoría por boleta.

### Vendedores y rendiciones
- Comisiones, rangos de talonario, cobrado, pendiente y comisión estimada.
- Boletas disponibles en poder de cada vendedor y acción de reclamo.
- Planilla consolidada para comisión directiva.

### Día del sorteo (central de cobertura)
- Planilla de jugadas **agrupada por número exacto** (suma duplicados).
- Alerta de **tope de banca** por número con sugerencia de dividir la jugada.
- Exportación a Excel y PDF, copia al portapapeles y **modo agencia** con números grandes.
- **Bono Contado paso 1**: jugada de 2 cifras para la Vespertina, agrupada.
- Carga del resultado de la Vespertina y detección automática de aciertos por terminación.
- Cálculo del pago (`apuesta × multiplicador`) y orden de **reinversión exacta** para la Nocturna.

### Configuración paramétrica
- Club, título, estado, cifras, boletas, números por boleta, precio, cuotas, fechas, premios, multiplicadores, Bono Contado y tope de banca.
- **Simulador de margen en vivo** por boleta y campaña completa.
- Validación estricta de capacidad del universo, fechas, premios y bono.
- Exportación/importación de respaldo JSON.
- Carga de demo y reinicio de rifa.

---

## 🧱 Stack

- **React 18 + Vite + TypeScript**
- **Tailwind CSS 3** + Lucide Icons
- **Zustand** para estado
- **Firebase Firestore** con `persistentLocalCache` (offline). Si faltan credenciales, la app funciona en modo local (`localStorage`).
- **SheetJS (xlsx)** y **jsPDF + AutoTable** para exportaciones.
- **Vitest** para tests del dominio.

### Separación de capas
```
src/
  domain/           # tipos, motor de cobertura, inventario, validación, demo, formato
  services/         # Firebase, persistencia (Firestore/local), respaldo, normalización
  store/            # Zustand + acciones de negocio y persistencia
  components/       # UI reutilizable, layout, modales
  pages/            # Dashboard, Boletas, Vendedores, Sorteo, Configuración
  exporters/        # Excel y PDF
  lib/              # router por hash, estado local de UI
```

El motor de cálculo (`src/domain/coverageEngine.ts`) es puro y no depende de React ni de Firebase. Los tests cubren las reglas críticas.

---

## 🚀 Puesta en marcha

```bash
npm install
npm run dev
```

Abrí `http://localhost:5173`. En la pantalla inicial elegí **“Cargar datos de prueba”** para ver el sistema con 50 boletas en todos los estados.

### Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Typecheck + build de producción en `dist/` |
| `npm run preview` | Previsualizar build |
| `npm run test` | Vitest en modo watch |
| `npm run test:run` | Tests una vez |
| `npm run typecheck` | Chequeo de tipos |

---

## 🔥 Configurar Firebase Firestore

1. Creá un proyecto en [Firebase Console](https://console.firebase.google.com/) y una app web.
2. Habilitá **Cloud Firestore** en modo producción o prueba.
3. Copiá `.env.example` a `.env.local` y completá las credenciales:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

4. Publicá las reglas incluidas (sin autenticación, para uso interno del club):

```bash
firebase deploy --only firestore:rules
```

> ⚠️ **Seguridad**: `firestore.rules` permite lectura/escritura abierta porque esta versión no incluye login. No expongas la app públicamente sin agregar Firebase Auth y reglas por usuario/rol. Para un despliegue público, restringí el acceso y considerá reglas basadas en `request.auth`.

### Modelo de persistencia
- Documento `config/main`: configuración, vendedores y ledger de ingresos extraordinarios.
- Colección `tickets/{ticketNumber}`: solo boletas con datos propios (vendidas, asignadas, con historial). El inventario restante se reconstruye de forma determinística a partir de `numberSeed`, por lo que no se escriben miles de documentos vacíos.
- Caché offline persistente entre pestañas.
- Si Firestore falla al iniciar (red o reglas), la app muestra un aviso y continúa en **modo local** con respaldo en el dispositivo.

### Desplegar en Firebase Hosting (opcional)

```bash
npm run build
firebase deploy --only hosting
```

`firebase.json` ya apunta a `dist/`.

---

## 🧮 Reglas de negocio implementadas

1. **Solo boletas `PAID_FULL`** entran en la cobertura.
2. **Apuesta por número**:
   `Σ valorPremio / (multiplicadorBase / ubicaciones)`.
   El resultado se redondea hacia arriba por seguridad.
3. **Costo por boleta**:
   `apuestaPorNúmero × númerosPorBoleta + Bono Contado (si elegible y con números cargados)`.
4. **Caídas**: no se juegan. Al liberar, lo ya cobrado pasa a **Ingresos Extraordinarios por Mora** y los números vuelven a estar disponibles (misma boleta, con historial).
5. **Devoluciones**: se liberan con un clic; el dinero retenido queda registrado como ingreso por devolución.
6. **Anti-duplicados**: las jugadas se agrupan por número + posición, sumando montos.
7. **Tope de banca**: si la exposición de un número supera `maxBetPerNumberAlert`, se alerta y sugiere dividir la jugada.
8. **Bono Contado**:
   - Etapa 1: número de 2 cifras, apuesta fija por boleta, agrupado.
   - Acierto por terminación de la Vespertina.
   - Pago = apuesta × multiplicador.
   - Etapa 2: reinversión exacta del pago en el número de 4 cifras del comprador, a la cabeza, agrupado y con alerta de tope.
9. **Cuotas vencidas**: se calculan con `installmentIntervalDays` desde `soldAt`. El corte masivo marca caídas; la liberación consolida la mora.
10. **Inventario único**: generación determinística por semilla; las boletas trabajadas conservan sus números.

---

## 🧪 Demo

- 1.000 boletas (2 números cada una) en el universo de 4 cifras.
- 50 boletas simuladas:
  - 20 pagas al 100% (9 de contado con Bono Auto, 11 en cuotas completas).
  - 14 en cuotas (5 con cuotas vencidas para probar el corte).
  - 4 caídas con dinero parcial.
  - 4 devueltas.
  - 2 reservadas.
  - 6 disponibles en poder de vendedores.
- 4 vendedores con comisiones y rangos.
- Movimientos de mora y devolución en el ledger.
- Números repetidos en el Bono Contado para validar el agrupador y el tope.

---

## 📦 Exportaciones

- **Excel cobertura**: resumen, jugadas base, exposición, Bono E1, Bono E2 y ganadores.
- **Excel cobranza**: boletas, vendedores, pagos e ingresos extraordinarios.
- **Excel boletas**: listado completo.
- **PDF planilla de cobertura**: secciones por premio, alertas y bono.
- **Respaldo JSON**: configuración + boletas trabajadas + vendedores + ledger. Reconstruye el inventario al importar.

---

## 📌 Notas de implementación

- Los importes de apuesta se redondean hacia arriba (`Math.ceil`) para no quedar cortos en la cobertura.
- El Bono Contado se computa solo para boletas pagas al 100%, elegibles y con sus dos números cargados.
- El escenario del simulador asume que todas las boletas son de contado (peor caso de costo del bono).
- Los cambios de cifras, números por boleta o reducción por debajo de boletas con movimientos se bloquean para proteger la integridad del inventario.
- La app usa navegación por hash (`#/dashboard`, `#/tickets`, etc.), compatible con hosting estático.

---

## ✅ Tests

```bash
npm run test:run
```

Cobertura actual del dominio:
- Economía de premios y redondeos.
- Exclusión de boletas impagas/caídas.
- Agrupador anti-duplicados y tope de banca.
- Bono Contado: agrupación, aciertos por terminación, pago y reinversión.
- Mora y recaudación sin doble conteo.
- Inventario demo: 1.000 boletas, 2.000 números únicos, 50 boletas trabajadas.

---

## 🗺️ Próximos pasos sugeridos

- Autenticación y roles (admin, secretaría, vendedor) con reglas Firestore por usuario.
- Sincronización en tiempo real multi-dispositivo con `onSnapshot`.
- Edición de datos del comprador y auditoría de cambios de usuario.
- Historial de sorteos y edición de resultados guardada.
- Envío de recordatorios de cuota por WhatsApp/SMS.
- PWA instalable para uso en la cancha.

---

Hecho para que la secretaría del club y la comisión directiva jueguen con la cobertura resuelta.
