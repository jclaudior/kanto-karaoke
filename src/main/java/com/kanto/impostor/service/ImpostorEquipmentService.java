package com.kanto.impostor.service;

import com.kanto.domain.GroupMember;
import com.kanto.domain.KaraokeGroup;
import com.kanto.exception.ApiException;
import com.kanto.impostor.domain.ImpostorEquipment;
import com.kanto.impostor.domain.ImpostorPrintJob;
import com.kanto.impostor.dto.ImpostorDtos.*;
import com.kanto.impostor.repository.ImpostorEquipmentRepository;
import com.kanto.impostor.repository.ImpostorPrintJobRepository;
import com.kanto.repository.KaraokeGroupRepository;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

@Service
public class ImpostorEquipmentService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final List<String[]> DEFAULT_EQUIPMENTS = List.of(
            new String[]{"Gerador", "Energia principal da base"},
            new String[]{"Painel Elétrico", "Disjuntores e distribuição elétrica"},
            new String[]{"Sistema de Comunicação", "Rádio e transmissor central"},
            new String[]{"Computador Central", "Terminal de controle e logs"},
            new String[]{"Sistema de Refrigeração", "Controle térmico da área"},
            new String[]{"Controle de Iluminação", "Iluminação dos setores"}
    );

    private final ImpostorEquipmentRepository equipmentRepository;
    private final ImpostorPrintJobRepository printJobRepository;
    private final KaraokeGroupRepository groupRepository;
    private final GroupAuthorizationService authorizationService;

    public ImpostorEquipmentService(
            ImpostorEquipmentRepository equipmentRepository,
            ImpostorPrintJobRepository printJobRepository,
            KaraokeGroupRepository groupRepository,
            GroupAuthorizationService authorizationService
    ) {
        this.equipmentRepository = equipmentRepository;
        this.printJobRepository = printJobRepository;
        this.groupRepository = groupRepository;
        this.authorizationService = authorizationService;
    }

    @Transactional(readOnly = true)
    public List<EquipmentResponse> listEquipments(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        return equipmentRepository.findByGroupIdOrderByNameAsc(groupId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public EquipmentResponse createEquipment(Long groupId, Long userId, CreateEquipmentRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        ImpostorEquipment eq = new ImpostorEquipment();
        eq.setGroup(group);
        eq.setCode(generateUniqueCode());
        eq.setName(request.name().trim());
        eq.setDescription(request.description() != null && !request.description().isBlank() ? request.description().trim() : null);
        eq.setActive(true);
        eq.setCreatedBy(admin.getUser());
        return toResponse(equipmentRepository.save(eq));
    }

    @Transactional
    public List<EquipmentResponse> seedDefaultEquipments(Long groupId, Long userId) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        List<ImpostorEquipment> existing = equipmentRepository.findByGroupIdOrderByNameAsc(groupId);
        if (!existing.isEmpty()) {
            return existing.stream().map(this::toResponse).toList();
        }

        List<ImpostorEquipment> created = new ArrayList<>();
        for (String[] def : DEFAULT_EQUIPMENTS) {
            ImpostorEquipment eq = new ImpostorEquipment();
            eq.setGroup(group);
            eq.setCode(generateUniqueCode());
            eq.setName(def[0]);
            eq.setDescription(def[1]);
            eq.setActive(true);
            eq.setCreatedBy(admin.getUser());
            created.add(equipmentRepository.save(eq));
        }
        return created.stream().map(this::toResponse).toList();
    }

    @Transactional
    public EquipmentResponse updateEquipment(Long groupId, Long equipmentId, Long userId, UpdateEquipmentRequest request) {
        authorizationService.requireAdmin(groupId, userId);
        ImpostorEquipment eq = equipmentRepository.findByIdAndGroupId(equipmentId, groupId)
                .orElseThrow(() -> ApiException.notFound("Equipamento não encontrado neste grupo."));

        eq.setName(request.name().trim());
        eq.setDescription(request.description() != null && !request.description().isBlank() ? request.description().trim() : null);
        if (request.active() != null) {
            eq.setActive(request.active());
        }
        return toResponse(equipmentRepository.save(eq));
    }

    @Transactional
    public PrintJobResponse recordPrintJob(Long groupId, Long userId, RecordPrintJobRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));
        ImpostorEquipment eq = equipmentRepository.findByIdAndGroupId(request.equipmentId(), groupId)
                .orElseThrow(() -> ApiException.notFound("Equipamento não encontrado."));

        ImpostorPrintJob job = new ImpostorPrintJob();
        job.setGroup(group);
        job.setEquipment(eq);
        job.setUser(admin.getUser());
        job.setPrinterModel(request.printerModel());
        job.setStatus(request.status());
        job.setErrorMessage(request.errorMessage());
        return toPrintJobResponse(printJobRepository.save(job));
    }

    @Transactional
    public PrintJobResponse updatePrintJobStatus(Long groupId, Long jobId, Long userId, UpdatePrintJobStatusRequest request) {
        authorizationService.requireAdmin(groupId, userId);
        ImpostorPrintJob job = printJobRepository.findByIdAndGroupId(jobId, groupId)
                .orElseThrow(() -> ApiException.notFound("Registro de impressão não encontrado."));

        job.setStatus(request.status());
        if (request.errorMessage() != null) {
            job.setErrorMessage(request.errorMessage());
        }
        return toPrintJobResponse(printJobRepository.save(job));
    }

    @Transactional(readOnly = true)
    public List<PrintJobResponse> listPrintJobs(Long groupId, Long userId) {
        authorizationService.requireAdmin(groupId, userId);
        return printJobRepository.findTop50ByGroupIdOrderByCreatedAtDesc(groupId)
                .stream()
                .map(this::toPrintJobResponse)
                .toList();
    }

    public EquipmentResponse toResponse(ImpostorEquipment eq) {
        return new EquipmentResponse(
                eq.getId(),
                eq.getGroup().getId(),
                eq.getCode(),
                eq.getName(),
                eq.getDescription(),
                eq.isActive(),
                "/equipamento/" + eq.getCode(),
                eq.getCreatedAt()
        );
    }

    private PrintJobResponse toPrintJobResponse(ImpostorPrintJob job) {
        return new PrintJobResponse(
                job.getId(),
                job.getEquipment().getId(),
                job.getEquipment().getCode(),
                job.getEquipment().getName(),
                job.getUser().getId(),
                job.getUser().getDisplayName(),
                job.getPrinterModel(),
                job.getStatus(),
                job.getErrorMessage(),
                job.getCreatedAt(),
                job.getUpdatedAt()
        );
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder("EQ-");
            for (int i = 0; i < 6; i++) {
                sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
            }
            String code = sb.toString();
            if (equipmentRepository.findByCodeIgnoreCase(code).isEmpty()) {
                return code;
            }
        }
        throw new IllegalStateException("Não foi possível gerar código único para equipamento.");
    }
}
