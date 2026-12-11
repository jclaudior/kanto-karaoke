package com.kanto.impostor.domain;

public final class ImpostorEnums {

    private ImpostorEnums() {}

    public enum ImpostorGameStatus {
        LOBBY,
        DISTRIBUINDO_PAPEIS,
        EM_ANDAMENTO,
        ELIMINACAO,
        REUNIAO,
        VOTACAO,
        RESULTADO_VOTACAO,
        FINALIZADA,
        CANCELADA
    }

    public enum ImpostorRole {
        TRIPULANTE,
        IMPOSTOR
    }

    public enum ImpostorWordType {
        NORMAL,
        IMPOSTOR,
        INFECTADA
    }

    public enum ImpostorEquipmentStatus {
        OPERACIONAL,
        SABOTAGEM_PROGRAMADA,
        SABOTADO,
        EM_REPARO
    }

    public enum ImpostorEliminationCause {
        PALAVRA_IMPOSTOR,
        PALAVRA_INFECTADA,
        VOTACAO
    }

    public enum ImpostorMeetingStatus {
        DISCUSSAO,
        VOTACAO,
        CONCLUIDA
    }

    public enum ImpostorTieRule {
        NO_EJECTION,
        RANDOM_FROM_TIED
    }

    public enum ImpostorWinnerTeam {
        TRIPULANTES,
        IMPOSTORES
    }

    public enum ImpostorPrintStatus {
        PREPARED,
        SENT,
        CONFIRMED_BY_PRINTER,
        PHYSICALLY_VALIDATED,
        FAILED
    }
}
