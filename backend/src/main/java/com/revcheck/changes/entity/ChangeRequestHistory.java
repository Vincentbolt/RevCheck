package com.revcheck.changes.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "change_request_history")
public class ChangeRequestHistory extends BaseEntity {
    @Column(name = "change_request_id", nullable = false)
    private UUID changeRequestId;
    @Column(name = "actor_id")
    private UUID actorId;
    @Column(name = "from_status")
    private String fromStatus;
    @Column(name = "to_status")
    private String toStatus;
    private String note;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private JsonNode snapshot;
}
