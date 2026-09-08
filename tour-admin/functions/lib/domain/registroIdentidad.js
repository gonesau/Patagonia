"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGISTRO_RATE_LIMIT = exports.REGISTRO_LINK_VIGENCIA_MS = void 0;
exports.normalizarEmail = normalizarEmail;
exports.normalizarTelefonoRegistro = normalizarTelefonoRegistro;
exports.normalizarDuiRegistro = normalizarDuiRegistro;
exports.parsearIdentificador = parsearIdentificador;
exports.camposConsultaIdentidad = camposConsultaIdentidad;
exports.enmascararNombre = enmascararNombre;
exports.camposFaltantesDe = camposFaltantesDe;
exports.esCandidatoActivo = esCandidatoActivo;
exports.resolverIdentidad = resolverIdentidad;
exports.calcularExpiracionLink = calcularExpiracionLink;
exports.evaluarToken = evaluarToken;
exports.mensajeTokenInvalido = mensajeTokenInvalido;
exports.codigoTokenInvalido = codigoTokenInvalido;
exports.puedeCompletarPorCupo = puedeCompletarPorCupo;
exports.yaInscritoEnTour = yaInscritoEnTour;
exports.permitirIntento = permitirIntento;
exports.parchesCamposVacios = parchesCamposVacios;
exports.validarAltaPublica = validarAltaPublica;
exports.planificarCompletarRegistro = planificarCompletarRegistro;
exports.debeOmitirConfirmacionEmail = debeOmitirConfirmacionEmail;
exports.buildSearchPrefixes = buildSearchPrefixes;
exports.REGISTRO_LINK_VIGENCIA_MS = 7 * 24 * 60 * 60 * 1000;
exports.REGISTRO_RATE_LIMIT = 8;
function soloDigitos(value) {
    return value.replace(/\D/g, "");
}
function normalizarEmail(value) {
    return value.trim().toLowerCase();
}
function normalizarTelefonoRegistro(value) {
    const digits = soloDigitos(value);
    if (digits.length === 11 && digits.startsWith("503")) {
        return digits.slice(3);
    }
    if (digits.length === 8) {
        return digits;
    }
    return null;
}
function normalizarDuiRegistro(value) {
    const digits = soloDigitos(value);
    if (digits.length !== 9) {
        return null;
    }
    return digits;
}
function parsearIdentificador(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    if (trimmed.includes("@")) {
        const email = normalizarEmail(trimmed);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return null;
        }
        return { tipo: "email", valor: email };
    }
    const digits = soloDigitos(trimmed);
    if (digits.length === 9) {
        return { tipo: "dui", valor: digits };
    }
    const telefono = normalizarTelefonoRegistro(trimmed);
    if (telefono) {
        return { tipo: "telefono", valor: telefono };
    }
    return null;
}
function camposConsultaIdentidad(tipo) {
    if (tipo === "email") {
        return ["email", "emailNormalizado"];
    }
    if (tipo === "telefono") {
        return ["telefono", "telefonoNormalizado", "telefonoWhatsapp", "telefonoWhatsappNormalizado"];
    }
    return ["dui", "duiNormalizado"];
}
function enmascararNombre(nombre, apellido) {
    const primerNombre = nombre.trim().split(/\s+/)[0] ?? "";
    const inicial = apellido.trim().charAt(0).toUpperCase();
    if (!primerNombre) {
        return "Viajero registrado";
    }
    return inicial ? `${primerNombre} ${inicial}.` : primerNombre;
}
function camposFaltantesDe(candidato) {
    const faltantes = [];
    if (!candidato.email?.trim()) {
        faltantes.push("email");
    }
    if (!candidato.telefono?.trim()) {
        faltantes.push("telefono");
    }
    if (!candidato.dui?.trim()) {
        faltantes.push("dui");
    }
    if (!candidato.fechaNacimientoPresente) {
        faltantes.push("fechaNacimiento");
    }
    if (!candidato.contactoEmergenciaNombre?.trim()) {
        faltantes.push("contactoEmergenciaNombre");
    }
    if (!candidato.contactoEmergenciaTel?.trim()) {
        faltantes.push("contactoEmergenciaTel");
    }
    if (!candidato.restriccionesMedicas?.trim()) {
        faltantes.push("restriccionesMedicas");
    }
    return faltantes;
}
function esCandidatoActivo(candidato) {
    return candidato.activo && !candidato.eliminadoDefinitivamente;
}
function resolverIdentidad(identificador, candidatos) {
    if (!identificador) {
        return { resultado: "invalido" };
    }
    const activos = candidatos.filter(esCandidatoActivo);
    const unicos = new Map(activos.map((item) => [item.id, item]));
    if (unicos.size === 0) {
        return { resultado: "ninguno", identificador };
    }
    if (unicos.size > 1) {
        return { resultado: "ambiguo" };
    }
    const unico = Array.from(unicos.values())[0];
    return {
        resultado: "unico",
        previewNombre: enmascararNombre(unico.nombre, unico.apellido),
        camposFaltantes: camposFaltantesDe(unico),
    };
}
function calcularExpiracionLink(creadoEn, fechaInicioTour) {
    const porVigencia = new Date(creadoEn.getTime() + exports.REGISTRO_LINK_VIGENCIA_MS);
    return fechaInicioTour.getTime() < porVigencia.getTime() ? fechaInicioTour : porVigencia;
}
function evaluarToken(input) {
    if (input.estado === "usado") {
        return "usado";
    }
    if (input.estado === "revocado") {
        return "revocado";
    }
    if (input.expiraEn.getTime() <= input.ahora.getTime()) {
        return "expirado";
    }
    return "valido";
}
function mensajeTokenInvalido(estado) {
    if (estado === "usado") {
        return "Este enlace ya fue usado.";
    }
    if (estado === "revocado") {
        return "Este enlace ya no está disponible.";
    }
    return "Este enlace expiró. Pedile al administrador uno nuevo.";
}
function codigoTokenInvalido(estado) {
    if (estado === "usado") {
        return "TOKEN_USADO";
    }
    if (estado === "revocado") {
        return "TOKEN_REVOCADO";
    }
    return "TOKEN_EXPIRADO";
}
function puedeCompletarPorCupo(inscritosActivos, cupoMaximo) {
    return inscritosActivos < cupoMaximo;
}
function yaInscritoEnTour(vagoId, inscripciones) {
    return inscripciones.some((item) => item.vagoId === vagoId && item.estado !== "cancelado");
}
function permitirIntento(intentosEnVentana, limite = exports.REGISTRO_RATE_LIMIT) {
    return intentosEnVentana < limite;
}
function parchesCamposVacios(candidato, datos) {
    const parches = {};
    const email = datos.email?.trim() ? normalizarEmail(datos.email) : "";
    const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) : null;
    const dui = datos.dui?.trim() ? normalizarDuiRegistro(datos.dui) : null;
    const whatsapp = datos.telefonoWhatsapp?.trim() ? normalizarTelefonoRegistro(datos.telefonoWhatsapp) : null;
    if (!candidato.email?.trim() && email) {
        parches.email = email;
        parches.emailNormalizado = email;
    }
    if (!candidato.telefono?.trim() && telefono) {
        parches.telefono = telefono;
        parches.telefonoNormalizado = telefono;
    }
    if (!candidato.dui?.trim() && dui) {
        parches.dui = dui;
        parches.duiNormalizado = dui;
    }
    if (whatsapp) {
        parches.telefonoWhatsapp = whatsapp;
        parches.telefonoWhatsappNormalizado = whatsapp;
    }
    if (!candidato.contactoEmergenciaNombre?.trim() && datos.contactoEmergenciaNombre?.trim()) {
        parches.contactoEmergenciaNombre = datos.contactoEmergenciaNombre.trim();
    }
    if (!candidato.contactoEmergenciaTel?.trim() && datos.contactoEmergenciaTel?.trim()) {
        const tel = normalizarTelefonoRegistro(datos.contactoEmergenciaTel);
        if (tel) {
            parches.contactoEmergenciaTel = tel;
        }
    }
    if (!candidato.fechaNacimientoPresente && datos.fechaNacimiento?.trim()) {
        parches.fechaNacimiento = datos.fechaNacimiento.trim();
    }
    if (!candidato.restriccionesMedicas?.trim() && datos.restriccionesMedicas?.trim()) {
        parches.restriccionesMedicas = datos.restriccionesMedicas.trim();
    }
    if (datos.contactoEmergenciaRelacion?.trim()) {
        parches.contactoEmergenciaRelacion = datos.contactoEmergenciaRelacion.trim();
    }
    if (datos.genero?.trim()) {
        parches.genero = datos.genero.trim();
    }
    return parches;
}
function validarAltaPublica(datos) {
    if (!datos.nombre.trim() || !datos.apellido.trim()) {
        return "Nombre y apellido son obligatorios.";
    }
    const email = datos.email?.trim() ? normalizarEmail(datos.email) : "";
    const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) : null;
    if (!email && !telefono) {
        return "Indicá teléfono o email.";
    }
    if (datos.email?.trim() && !email) {
        return "Correo inválido.";
    }
    if (datos.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return "Correo inválido.";
    }
    if (datos.telefono?.trim() && !telefono) {
        return "Teléfono inválido.";
    }
    if (datos.dui?.trim() && !normalizarDuiRegistro(datos.dui)) {
        return "DUI inválido.";
    }
    if (datos.telefonoWhatsapp?.trim() && !normalizarTelefonoRegistro(datos.telefonoWhatsapp)) {
        return "WhatsApp inválido.";
    }
    if (datos.contactoEmergenciaTel?.trim() && !normalizarTelefonoRegistro(datos.contactoEmergenciaTel)) {
        return "Teléfono de emergencia inválido.";
    }
    return null;
}
function candidatoUnico(candidatos) {
    const activos = candidatos.filter(esCandidatoActivo);
    const unicos = new Map(activos.map((item) => [item.id, item]));
    if (unicos.size !== 1) {
        return null;
    }
    return Array.from(unicos.values())[0];
}
function planificarCompletarRegistro(input) {
    if (input.tokenEstado !== "valido") {
        const estado = input.tokenEstado;
        return {
            tipo: "error",
            codigo: codigoTokenInvalido(estado),
            mensaje: mensajeTokenInvalido(estado),
            consumirToken: false,
        };
    }
    if (input.tourCancelado) {
        return {
            tipo: "error",
            codigo: "TOUR_NO_DISPONIBLE",
            mensaje: "Este tour ya no admite inscripciones.",
            consumirToken: false,
        };
    }
    if (!puedeCompletarPorCupo(input.inscritosActivos, input.cupoMaximo)) {
        return {
            tipo: "error",
            codigo: "SIN_CUPO",
            mensaje: "No hay cupos disponibles para este tour.",
            consumirToken: false,
        };
    }
    if (!input.identificador) {
        return {
            tipo: "error",
            codigo: "IDENTIFICADOR_INVALIDO",
            mensaje: "Ingresá un DUI, correo o WhatsApp válido.",
            consumirToken: false,
        };
    }
    const unico = candidatoUnico(input.candidatos);
    const activos = input.candidatos.filter(esCandidatoActivo);
    const ids = new Set(activos.map((item) => item.id));
    if (input.decision === "enlazar") {
        if (ids.size === 0) {
            return {
                tipo: "error",
                codigo: "DATOS_INVALIDOS",
                mensaje: "No encontramos un perfil para enlazar. Completá el formulario.",
                consumirToken: false,
            };
        }
        if (!unico) {
            return {
                tipo: "error",
                codigo: "AMBIGUO",
                mensaje: "No pudimos identificarte con seguridad. Contactá a administración.",
                consumirToken: false,
            };
        }
        if (yaInscritoEnTour(unico.id, input.inscripciones)) {
            return {
                tipo: "error",
                codigo: "YA_INSCRITO",
                mensaje: "Ya estás inscrito en este tour.",
                consumirToken: false,
            };
        }
        return {
            tipo: "inscribir_existente",
            vagoId: unico.id,
            parches: parchesCamposVacios(unico, input.datos),
            consumirToken: true,
        };
    }
    const errorDatos = validarAltaPublica(input.datos);
    if (errorDatos) {
        return {
            tipo: "error",
            codigo: "DATOS_INVALIDOS",
            mensaje: errorDatos,
            consumirToken: false,
        };
    }
    const duiNuevo = input.datos.dui?.trim() ? normalizarDuiRegistro(input.datos.dui) : null;
    const emailNuevo = input.datos.email?.trim() ? normalizarEmail(input.datos.email) : "";
    const duiEnUso = activos.find((item) => duiNuevo && normalizarDuiRegistro(item.dui ?? "") === duiNuevo);
    if (duiEnUso) {
        return {
            tipo: "requiere_confirmacion",
            previewNombre: enmascararNombre(duiEnUso.nombre, duiEnUso.apellido),
            consumirToken: false,
        };
    }
    const emailEnUso = activos.find((item) => emailNuevo && normalizarEmail(item.email ?? "") === emailNuevo);
    if (emailEnUso && ids.size === 1) {
        return {
            tipo: "requiere_confirmacion",
            previewNombre: enmascararNombre(emailEnUso.nombre, emailEnUso.apellido),
            consumirToken: false,
        };
    }
    if (ids.size > 1) {
        return {
            tipo: "error",
            codigo: "AMBIGUO",
            mensaje: "Hay más de un perfil con esos datos. Contactá a administración.",
            consumirToken: false,
        };
    }
    if (unico && yaInscritoEnTour(unico.id, input.inscripciones) && input.identificador.tipo !== "telefono") {
        return {
            tipo: "requiere_confirmacion",
            previewNombre: enmascararNombre(unico.nombre, unico.apellido),
            consumirToken: false,
        };
    }
    return {
        tipo: "crear_e_inscribir",
        datos: input.datos,
        consumirToken: true,
    };
}
function debeOmitirConfirmacionEmail(email, montoTotal) {
    const correo = typeof email === "string" ? email.trim() : "";
    return {
        omitir: correo.length === 0,
        incluirMonto: Number.isFinite(montoTotal) && montoTotal > 0,
    };
}
function buildSearchPrefixes(data) {
    const base = [data.nombre, data.apellido, data.email, data.telefono]
        .filter((value) => Boolean(value?.trim()))
        .map((value) => value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim());
    const prefixes = new Set();
    for (const item of base) {
        for (let index = 1; index <= item.length; index += 1) {
            prefixes.add(item.slice(0, index));
            if (prefixes.size >= 40) {
                return Array.from(prefixes);
            }
        }
    }
    return Array.from(prefixes);
}
//# sourceMappingURL=registroIdentidad.js.map