export interface IMapper<TDbModel, TDomainEntity, TResponseDTO, TRequestDTO, TDomainCommand, TDbCreationAttributes> {
  // --- READ PATH ---
  toDomain(dbEntity: TDbModel): TDomainEntity;
  toDTO(domainEntity: TDomainEntity): TResponseDTO;

  // --- WRITE PATH ---
  toCommand(requestDTO: TRequestDTO): TDomainCommand;
  toPersistence(command: TDomainCommand): TDbCreationAttributes;
}

export abstract class BaseMapper<TDbModel, TDomainEntity, TResponseDTO, TRequestDTO, TDomainCommand, TDbCreationAttributes> implements IMapper<
  TDbModel,
  TDomainEntity,
  TResponseDTO,
  TRequestDTO,
  TDomainCommand,
  TDbCreationAttributes
> {
  // Abstract Single-Item Transformations
  public abstract toDomain(dbEntity: TDbModel): TDomainEntity;
  public abstract toDTO(domainEntity: TDomainEntity): TResponseDTO;
  public abstract toCommand(requestDTO: TRequestDTO): TDomainCommand;
  public abstract toPersistence(command: TDomainCommand): TDbCreationAttributes;

  // Batch Read Transformations
  public toDomainList(dbEntities: TDbModel[]): TDomainEntity[] {
    return dbEntities.map((entity) => this.toDomain(entity));
  }

  public toDTOList(domainEntities: TDomainEntity[]): TResponseDTO[] {
    return domainEntities.map((entity) => this.toDTO(entity));
  }

  // Batch Write Transformations
  public toCommandList(requestDTOs: TRequestDTO[]): TDomainCommand[] {
    return requestDTOs.map((dto) => this.toCommand(dto));
  }

  public toPersistenceList(commands: TDomainCommand[]): TDbCreationAttributes[] {
    return commands.map((cmd) => this.toPersistence(cmd));
  }
}
