package com.syncforge.workspace;

import com.syncforge.audit.AuditService;
import com.syncforge.common.DomainExceptions.ConflictException;
import com.syncforge.common.DomainExceptions.ForbiddenException;
import com.syncforge.common.DomainExceptions.ResourceNotFoundException;
import com.syncforge.user.User;
import com.syncforge.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class WorkspaceService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    public WorkspaceService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository memberRepository,
            UserRepository userRepository,
            AuditService auditService
    ) {
        this.workspaceRepository = workspaceRepository;
        this.memberRepository = memberRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
    }

    @Transactional
    public WorkspaceDtos.WorkspaceResponse createWorkspace(UUID userId, WorkspaceDtos.CreateWorkspaceRequest request) {
        Workspace workspace = new Workspace(UUID.randomUUID(), request.name().trim(), userId);
        workspaceRepository.save(workspace);

        WorkspaceMember owner = new WorkspaceMember(UUID.randomUUID(), workspace.getId(), userId, WorkspaceRole.OWNER);
        memberRepository.save(owner);

        auditService.record(userId, workspace.getId(), "WORKSPACE_CREATED", workspace.getId(), workspace.getName());
        return new WorkspaceDtos.WorkspaceResponse(
                workspace.getId(),
                workspace.getName(),
                workspace.getOwnerId(),
                WorkspaceRole.OWNER,
                workspace.getCreatedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<WorkspaceDtos.WorkspaceResponse> listUserWorkspaces(UUID userId) {
        List<WorkspaceMember> memberships = memberRepository.findByUserId(userId);
        if (memberships.isEmpty()) {
            return List.of();
        }
        Map<UUID, WorkspaceRole> roleByWorkspace = memberships.stream()
                .collect(Collectors.toMap(WorkspaceMember::getWorkspaceId, WorkspaceMember::getRole));
        List<Workspace> workspaces = workspaceRepository.findByIdInOrderByCreatedAtAsc(
                memberships.stream().map(WorkspaceMember::getWorkspaceId).toList()
        );
        return workspaces.stream()
                .map(ws -> new WorkspaceDtos.WorkspaceResponse(
                        ws.getId(),
                        ws.getName(),
                        ws.getOwnerId(),
                        roleByWorkspace.get(ws.getId()),
                        ws.getCreatedAt()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public WorkspaceDtos.WorkspaceDetailResponse getWorkspaceDetail(UUID workspaceId, UUID userId) {
        WorkspaceMember membership = requireMember(workspaceId, userId);
        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));

        List<WorkspaceMember> members = memberRepository.findByWorkspaceId(workspaceId);
        Map<UUID, User> usersById = userRepository.findAllById(
                        members.stream().map(WorkspaceMember::getUserId).toList()
                ).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<WorkspaceDtos.MemberResponse> memberDtos = members.stream()
                .map(m -> {
                    User u = usersById.get(m.getUserId());
                    return new WorkspaceDtos.MemberResponse(
                            m.getUserId(),
                            u != null ? u.getName() : "Unknown",
                            u != null ? u.getEmail() : "",
                            m.getRole()
                    );
                })
                .toList();

        return new WorkspaceDtos.WorkspaceDetailResponse(
                workspace.getId(),
                workspace.getName(),
                workspace.getOwnerId(),
                membership.getRole(),
                workspace.getCreatedAt(),
                memberDtos
        );
    }

    @Transactional
    public WorkspaceDtos.MemberResponse addMember(UUID workspaceId, UUID actorUserId, WorkspaceDtos.AddMemberRequest request) {
        WorkspaceMember actor = requireMember(workspaceId, actorUserId);
        if (actor.getRole() != WorkspaceRole.OWNER) {
            throw new ForbiddenException("Only workspace owners can add members");
        }

        User target = userRepository.findByEmailIgnoreCase(request.email().trim())
                .orElseThrow(() -> new ResourceNotFoundException("User with email not found"));

        if (memberRepository.existsByWorkspaceIdAndUserId(workspaceId, target.getId())) {
            throw new ConflictException("User is already a member of this workspace");
        }

        WorkspaceMember member = new WorkspaceMember(UUID.randomUUID(), workspaceId, target.getId(), request.role());
        memberRepository.save(member);

        auditService.record(actorUserId, workspaceId, "WORKSPACE_MEMBER_ADDED", target.getId(), request.role().name());
        return new WorkspaceDtos.MemberResponse(target.getId(), target.getName(), target.getEmail(), member.getRole());
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireMember(UUID workspaceId, UUID userId) {
        if (!workspaceRepository.existsById(workspaceId)) {
            throw new ResourceNotFoundException("Workspace not found");
        }
        return memberRepository.findByWorkspaceIdAndUserId(workspaceId, userId)
                .orElseThrow(() -> new ForbiddenException("You do not have access to this workspace"));
    }

    @Transactional(readOnly = true)
    public void requireWriteAccess(UUID workspaceId, UUID userId) {
        WorkspaceMember member = requireMember(workspaceId, userId);
        if (member.getRole() == WorkspaceRole.VIEWER) {
            throw new ForbiddenException("Viewers cannot modify workspace data");
        }
    }
}
